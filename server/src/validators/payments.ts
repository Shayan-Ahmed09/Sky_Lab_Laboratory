import { z } from 'zod';
import { pageQuerySchema, strictText } from './common';

export const PAYMENT_STATUSES = [
  'unpaid',
  'initiated',
  'pending_verification',
  'paid',
  'failed',
  'rejected',
  'refund_pending',
  'refunded',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const statusListSchema = z
  .string()
  .trim()
  .max(200)
  .optional()
  .refine(
    (value) =>
      !value ||
      value
        .split(',')
        .map((item) => item.trim())
        .every((item) => (PAYMENT_STATUSES as readonly string[]).includes(item)),
    'Unknown payment status filter.',
  );

export const paymentListQuerySchema = pageQuerySchema.merge(
  z.object({
    search: z.string().trim().max(120).optional(),
    status: statusListSchema,
  }),
);

export const adminPaymentListQuerySchema = pageQuerySchema.merge(
  z.object({
    search: z.string().trim().max(120).optional(),
    status: statusListSchema,
    mode: z.enum(['manual', 'gateway']).optional(),
  }),
);

export const initiatePaymentSchema = z
  .object({
    bookingId: z.string().uuid('Select a valid booking.'),
  })
  .strict();

export const transactionReferenceSchema = z
  .string()
  .trim()
  .min(4, 'Enter the Easypaisa transaction ID shown in your payment confirmation.')
  .max(120, 'That transaction reference is too long.')
  .regex(/^[A-Za-z0-9._\-/]+$/, 'Use only letters, numbers, dots, dashes and slashes in the transaction ID.');

export const submitPaymentProofSchema = z
  .object({
    transactionReference: transactionReferenceSchema,
    note: z.string().trim().max(300).optional(),
  })
  .strict();

export const verifyPaymentSchema = z
  .object({
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .optional();

export const rejectPaymentSchema = z
  .object({
    reason: strictText(3, 500, 'Rejection reason'),
  })
  .strict();

export const requestRefundSchema = z
  .object({
    reason: strictText(5, 500, 'Refund reason'),
  })
  .strict();

export const completeRefundSchema = z
  .object({
    confirmationReference: strictText(3, 160, 'Refund confirmation reference'),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const gatewayWebhookSchema = z
  .object({
    eventId: strictText(1, 200, 'Event id'),
    paymentReference: strictText(4, 80, 'Payment reference'),
    status: z.enum(['paid', 'failed', 'pending']),
    transactionId: z.string().trim().max(160).optional(),
    amount: z.coerce.number().finite().nonnegative(),
    currency: z.literal('PKR'),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();
