import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, created, ok } from '../lib/http';
import { badRequest } from '../lib/errors';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { writeLimiter } from '../middleware/rate-limit';
import { idParamSchema, pagination } from '../validators/common';
import {
  initiatePaymentSchema,
  paymentListQuerySchema,
  submitPaymentProofSchema,
} from '../validators/payments';
import {
  downloadReceipt,
  getPaymentForActor,
  handleGatewayWebhook,
  initiatePayment,
  listMyPayments,
  paymentConfig,
  retryPayment,
  submitPaymentProof,
} from '../services/payment.service';
import { env } from '../config/env';

export const paymentsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxPaymentReceiptMb * 1024 * 1024, files: 1 },
});

/**
 * Provider callback. Mounted before authentication because the caller is the
 * Easypaisa merchant bridge, not a signed-in patient. The raw body is required
 * so the HMAC signature can be verified without trusting parsed JSON.
 */
paymentsRouter.post(
  '/webhook/easypaisa',
  writeLimiter,
  asyncHandler(async (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      throw badRequest('The payment callback must be sent as a raw JSON body.');
    }
    const signature =
      (req.headers['x-easypaisa-signature'] as string | undefined) ??
      (req.headers['x-payment-signature'] as string | undefined);
    const result = await handleGatewayWebhook(req.body, signature);
    ok(res, result);
  }),
);

paymentsRouter.use(authenticate);

paymentsRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    ok(res, await paymentConfig());
  }),
);

paymentsRouter.get(
  '/my',
  validate({ query: paymentListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      status?: string;
      page: number;
      pageSize: number;
    };
    const { limit, offset } = pagination(query);
    const result = await listMyPayments(req.user!, {
      search: query.search,
      status: query.status,
      limit,
      offset,
    });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

paymentsRouter.post(
  '/initiate',
  writeLimiter,
  validate({ body: initiatePaymentSchema }),
  asyncHandler(async (req, res) => {
    const payment = await initiatePayment(req.user!, req.body.bookingId);
    created(res, { payment });
  }),
);

paymentsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { payment: await getPaymentForActor(req.user!, req.params.id) });
  }),
);

paymentsRouter.post(
  '/:id/submit',
  writeLimiter,
  upload.single('receipt'),
  validate({ params: idParamSchema, body: submitPaymentProofSchema }),
  asyncHandler(async (req, res) => {
    const payment = await submitPaymentProof(
      req.user!,
      req.params.id,
      {
        transactionReference: req.body.transactionReference,
        note: req.body.note,
      },
      req.file,
    );
    ok(res, { payment });
  }),
);

paymentsRouter.post(
  '/:id/retry',
  writeLimiter,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { payment: await retryPayment(req.user!, req.params.id) });
  }),
);

paymentsRouter.get(
  '/:id/receipt',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, await downloadReceipt(req.user!, req.params.id));
  }),
);
