import { Router } from 'express';
import { asyncHandler, ok } from '../../lib/http';
import { validate } from '../../middleware/validate';
import { idParamSchema, pagination } from '../../validators/common';
import {
  adminPaymentListQuerySchema,
  completeRefundSchema,
  rejectPaymentSchema,
  requestRefundSchema,
  verifyPaymentSchema,
} from '../../validators/payments';
import {
  completeRefund,
  downloadReceipt,
  getPaymentForActor,
  getPaymentMetrics,
  listAdminPayments,
  rejectManualPayment,
  requestRefund,
  verifyGatewayPayment,
  verifyManualPayment,
} from '../../services/payment.service';

export const adminPaymentsRouter = Router();

adminPaymentsRouter.get(
  '/metrics',
  asyncHandler(async (_req, res) => {
    ok(res, await getPaymentMetrics());
  }),
);

adminPaymentsRouter.get(
  '/',
  validate({ query: adminPaymentListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      status?: string;
      mode?: 'manual' | 'gateway';
      page: number;
      pageSize: number;
    };
    const { limit, offset } = pagination(query);
    const result = await listAdminPayments({
      search: query.search,
      status: query.status,
      mode: query.mode,
      limit,
      offset,
    });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

adminPaymentsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { payment: await getPaymentForActor(req.user!, req.params.id) });
  }),
);

adminPaymentsRouter.get(
  '/:id/receipt',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, await downloadReceipt(req.user!, req.params.id));
  }),
);

adminPaymentsRouter.post(
  '/:id/verify',
  validate({ params: idParamSchema, body: verifyPaymentSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { payment: await verifyManualPayment(req.user!, req.params.id, req.body?.note) });
  }),
);

adminPaymentsRouter.post(
  '/:id/reject',
  validate({ params: idParamSchema, body: rejectPaymentSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { payment: await rejectManualPayment(req.user!, req.params.id, req.body.reason) });
  }),
);

adminPaymentsRouter.post(
  '/:id/gateway-status',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, await verifyGatewayPayment(req.user!, req.params.id));
  }),
);

adminPaymentsRouter.post(
  '/:id/refund',
  validate({ params: idParamSchema, body: requestRefundSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { payment: await requestRefund(req.user!, req.params.id, req.body.reason) });
  }),
);

adminPaymentsRouter.post(
  '/:id/refund-complete',
  validate({ params: idParamSchema, body: completeRefundSchema }),
  asyncHandler(async (req, res) => {
    ok(res, {
      payment: await completeRefund(
        req.user!,
        req.params.id,
        req.body.confirmationReference,
        req.body.note,
      ),
    });
  }),
);
