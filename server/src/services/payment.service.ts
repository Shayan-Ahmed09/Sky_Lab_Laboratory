import crypto from 'node:crypto';
import { getDb } from '../db/adapter';
import type { Queryable } from '../db/adapter';
import { badRequest, conflict, notFound, serviceUnavailable, unauthorized } from '../lib/errors';
import { todayInAppTz } from '../lib/time';
import { generatePaymentReference } from '../lib/reference';
import { validateReceiptFile } from '../lib/files';
import { env } from '../config/env';
import { getSettings } from '../repositories/settings.repo';
import {
  attachLatestPayments,
  failOpenPaymentsForBooking,
  findPaymentByReference,
  getLatestPaymentForBooking,
  getPayment,
  getPaymentDetail,
  getPaymentForUpdate,
  insertGatewayEvent,
  insertPayment,
  listPayments,
  markRefundPendingForBooking,
  paymentMetrics,
  paymentReferenceExists,
  submittedReferenceExists,
  updatePayment,
  writePaymentEvent,
} from '../repositories/payments.repo';
import { createNotification } from '../repositories/notifications.repo';
import { writeAudit } from '../repositories/audit.repo';
import { getPaymentReceiptStorage } from './storage.service';
import { gatewayWebhookSchema, type PaymentStatus } from '../validators/payments';
import type { AuthUser } from '../types/express';

const OPEN_PAYMENT_STATUSES: PaymentStatus[] = [
  'unpaid',
  'initiated',
  'pending_verification',
  'failed',
  'rejected',
];

const BOOKING_PAYABLE_STATUSES = [
  'pending_review',
  'approved',
  'collector_assigned',
  'sample_collected',
  'received_at_lab',
  'processing',
];

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function gatewayConfigured(): boolean {
  return env.paymentGatewayConfigured;
}

export async function paymentConfig() {
  const settings = await getSettings(getDb());
  const effectiveMode: 'manual' | 'gateway' =
    settings.paymentMode === 'gateway' && gatewayConfigured() ? 'gateway' : 'manual';
  return {
    mode: effectiveMode,
    selectedMode: settings.paymentMode,
    gatewayConfigured: gatewayConfigured(),
    fallbackToManual: settings.paymentMode === 'gateway' && !gatewayConfigured(),
    method: 'easypaisa' as const,
    receivingNumber: settings.easypaisaReceivingNumber,
    accountTitle: settings.easypaisaAccountTitle,
    currency: 'PKR' as const,
    homeCollectionFee: settings.homeCollectionFee,
    paymentRequired: settings.paymentRequired,
    maxReceiptMb: env.maxPaymentReceiptMb,
  };
}

export async function payableTotal(
  q: Queryable,
  bookingId: string,
): Promise<{ subtotal: number; fee: number; total: number }> {
  const rows = await q.query<{
    subtotal: number;
    test_count: number;
    missing_prices: number;
  }>(
    `SELECT coalesce(sum(price), 0)::float8 AS subtotal,
            count(*)::int AS test_count,
            count(*) FILTER (WHERE price IS NULL)::int AS missing_prices
     FROM booking_tests WHERE booking_id = $1`,
    [bookingId],
  );
  const row = rows[0];
  if (!row || Number(row.test_count) === 0) {
    throw badRequest('This booking has no tests to pay for.');
  }
  if (Number(row.missing_prices) > 0) {
    throw badRequest(
      'One or more selected tests do not have a configured price. Contact the laboratory before paying.',
    );
  }
  const settings = await getSettings(q);
  const subtotal = roundMoney(Number(row.subtotal));
  const fee = roundMoney(Number(settings.homeCollectionFee ?? 0));
  const total = roundMoney(subtotal + fee);
  if (total <= 0) {
    throw badRequest('This booking has no payable amount. Contact the laboratory for assistance.');
  }
  return { subtotal, fee, total };
}

async function notification(
  q: Queryable,
  payment: { patient_id: string; booking_id: string; payment_reference: string },
  title: string,
  message: string,
  type = 'payment_updated',
): Promise<void> {
  await createNotification(q, {
    userId: payment.patient_id,
    type,
    title,
    message,
    entityType: 'payment',
    entityId: payment.booking_id,
  });
}

function buildGatewayCheckoutUrl(
  paymentReference: string,
  amount: number,
  bookingReference: string,
): string {
  const url = new URL(env.easypaisaCheckoutUrl!);
  url.searchParams.set('payment_reference', paymentReference);
  url.searchParams.set('amount', amount.toFixed(2));
  url.searchParams.set('currency', 'PKR');
  url.searchParams.set('booking_reference', bookingReference);
  if (env.easypaisaStoreId) url.searchParams.set('store_id', env.easypaisaStoreId);
  if (env.easypaisaMerchantId) url.searchParams.set('merchant_id', env.easypaisaMerchantId);
  return url.toString();
}

export async function initiatePayment(actor: AuthUser, bookingId: string) {
  return getDb().transaction(async (q) => {
    const bookings = await q.query<Record<string, any>>(
      `SELECT id, reference, patient_id, status FROM bookings WHERE id = $1`,
      [bookingId],
    );
    const booking = bookings[0];
    if (!booking) throw notFound('Booking not found.');
    if (booking.patient_id !== actor.id) throw notFound('Booking not found.');
    if (!BOOKING_PAYABLE_STATUSES.includes(booking.status)) {
      throw conflict('This booking cannot accept a payment at this stage.');
    }

    const existing = await getLatestPaymentForBooking(q, bookingId);
    if (existing) {
      if (existing.status === 'paid') return getPaymentDetail(q, existing.id);
      if (['pending_verification', 'initiated', 'unpaid'].includes(existing.status)) {
        return getPaymentDetail(q, existing.id);
      }
    }

    const total = await payableTotal(q, bookingId);
    const settings = await getSettings(q);
    const useGateway = settings.paymentMode === 'gateway' && gatewayConfigured();
    const mode: 'manual' | 'gateway' = useGateway ? 'gateway' : 'manual';

    let reference = '';
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const candidate = generatePaymentReference(todayInAppTz());
      if (!(await paymentReferenceExists(q, candidate))) {
        reference = candidate;
        break;
      }
    }
    if (!reference) throw conflict('Could not allocate a payment reference. Please retry.');

    const checkoutUrl = useGateway
      ? buildGatewayCheckoutUrl(reference, total.total, booking.reference)
      : null;

    const payment = await insertPayment(q, {
      booking_id: bookingId,
      patient_id: actor.id,
      payment_reference: reference,
      method: 'easypaisa',
      amount: total.total,
      currency: 'PKR',
      status: useGateway ? 'initiated' : 'unpaid',
      payment_mode: mode,
      gateway_checkout_url: checkoutUrl,
      gateway_reference: useGateway ? reference : null,
    });

    await writePaymentEvent(q, {
      paymentId: payment.id,
      actorId: actor.id,
      actorRole: actor.role,
      event: 'payment.initiated',
      toStatus: payment.status,
      metadata: { amount: total.total, currency: 'PKR', mode },
    });
    await writeAudit(q, actor, 'payment.initiated', 'payment', payment.id, {
      bookingId,
      paymentReference: reference,
      amount: total.total,
      currency: 'PKR',
      mode,
    });
    return getPaymentDetail(q, payment.id);
  });
}

export async function listMyPayments(
  actor: AuthUser,
  filters: { search?: string; status?: string; limit: number; offset: number },
) {
  const result = await listPayments(getDb(), { ...filters, patientId: actor.id });
  return { ...result, items: result.items };
}

export async function listAdminPayments(filters: {
  search?: string;
  status?: string;
  mode?: string;
  limit: number;
  offset: number;
}) {
  const result = await listPayments(getDb(), filters);
  const metrics = await paymentMetrics(getDb());
  return { ...result, metrics };
}

export async function getPaymentMetrics() {
  return paymentMetrics(getDb());
}

export async function getPaymentForActor(actor: AuthUser, id: string) {
  const detail = await getPaymentDetail(getDb(), id);
  if (!detail) throw notFound('Payment not found.');
  if (actor.role !== 'admin' && detail.patient_id !== actor.id) {
    throw notFound('Payment not found.');
  }
  if (actor.role !== 'admin') {
    delete detail.verified_by_email;
    delete detail.gateway_reference;
  }
  return detail;
}

export async function submitPaymentProof(
  actor: AuthUser,
  id: string,
  input: { transactionReference: string; note?: string },
  file?: Express.Multer.File,
) {
  const validated = file ? validateReceiptFile(file) : null;
  let storedKey: string | null = null;
  const storage = getPaymentReceiptStorage();

  try {
    return await getDb().transaction(async (q) => {
      const payment = await getPaymentForUpdate(q, id);
      if (!payment) throw notFound('Payment not found.');
      if (payment.patient_id !== actor.id) throw notFound('Payment not found.');
      if (payment.payment_mode === 'gateway') {
        throw conflict(
          'Gateway payments are confirmed automatically by the provider. Manual receipts are not accepted for this payment.',
        );
      }
      if (!OPEN_PAYMENT_STATUSES.includes(payment.status)) {
        if (payment.status === 'pending_verification') {
          throw conflict('This payment is already awaiting verification.');
        }
        if (payment.status === 'paid') throw conflict('This payment is already marked as paid.');
        throw conflict('This payment can no longer accept new proof.');
      }
      if (await submittedReferenceExists(q, input.transactionReference, id)) {
        throw conflict('That transaction reference has already been submitted on another payment.');
      }

      if (validated && file) {
        storedKey = `${actor.id}/${payment.id}/${crypto.randomUUID()}-${validated.safeName}`;
        try {
          await storage.put(storedKey, file.buffer, validated.mime);
        } catch {
          throw serviceUnavailable(
            'Your payment receipt could not be stored. Please try again.',
            'STORAGE_ERROR',
          );
        }
      }

      const fields: Record<string, unknown> = {
        status: 'pending_verification',
        submitted_transaction_reference: input.transactionReference,
        submitted_at: new Date().toISOString(),
        rejection_reason: null,
        failure_reason: null,
      };
      if (validated && storedKey) {
        fields.receipt_storage_path = storedKey;
        fields.receipt_file_name = validated.safeName;
        fields.receipt_file_type = validated.mime;
        fields.receipt_file_size = file!.size;
      }
      const updated = await updatePayment(q, id, fields);
      await writePaymentEvent(q, {
        paymentId: id,
        actorId: actor.id,
        actorRole: actor.role,
        event: 'payment.proof_submitted',
        fromStatus: payment.status,
        toStatus: 'pending_verification',
        note: input.note ?? null,
        metadata: {
          transactionReference: input.transactionReference,
          receipt: Boolean(validated),
        },
      });
      await notification(
        q,
        payment as any,
        'Payment submitted for verification',
        `Payment ${payment.payment_reference} is awaiting laboratory verification. We will notify you once it is reviewed.`,
        'payment_submitted',
      );
      await writeAudit(q, actor, 'payment.proof_submitted', 'payment', id, {
        bookingId: payment.booking_id,
        transactionReference: input.transactionReference,
        hasReceipt: Boolean(validated),
      });
      return getPaymentDetail(q, updated!.id);
    });
  } catch (error) {
    if (storedKey) {
      await storage.remove(storedKey).catch(() => undefined);
    }
    if ((error as { code?: string }).code === '23505') {
      throw conflict('That transaction reference has already been used.');
    }
    throw error;
  }
}

export async function retryPayment(actor: AuthUser, id: string) {
  return getDb().transaction(async (q) => {
    const payment = await getPaymentForUpdate(q, id);
    if (!payment) throw notFound('Payment not found.');
    if (payment.patient_id !== actor.id) throw notFound('Payment not found.');
    if (['paid', 'pending_verification', 'refund_pending', 'refunded'].includes(payment.status)) {
      throw conflict(
        payment.status === 'pending_verification'
          ? 'This payment is already awaiting verification.'
          : 'This payment cannot be retried.',
      );
    }
    const settings = await getSettings(q);
    const useGateway = settings.paymentMode === 'gateway' && gatewayConfigured();
    const updated = await updatePayment(q, id, {
      status: useGateway ? 'initiated' : 'unpaid',
      rejection_reason: null,
      failure_reason: null,
      submitted_transaction_reference: null,
      submitted_at: null,
      gateway_checkout_url: useGateway ? payment.gateway_checkout_url : null,
    });
    await writePaymentEvent(q, {
      paymentId: id,
      actorId: actor.id,
      actorRole: actor.role,
      event: 'payment.retried',
      fromStatus: payment.status,
      toStatus: updated!.status,
    });
    await writeAudit(q, actor, 'payment.retried', 'payment', id, {
      bookingId: payment.booking_id,
    });
    return getPaymentDetail(q, id);
  });
}

export async function downloadReceipt(actor: AuthUser, id: string) {
  const payment = await getPayment(getDb(), id);
  if (!payment) throw notFound('Payment not found.');
  if (actor.role !== 'admin' && payment.patient_id !== actor.id) {
    throw notFound('Payment not found.');
  }
  if (!payment.receipt_storage_path) throw notFound('No receipt was uploaded for this payment.');
  const url = await getPaymentReceiptStorage().signedUrl(payment.receipt_storage_path, 300, {
    download: payment.receipt_file_name ?? undefined,
  });
  return {
    url,
    expiresIn: 300,
    file_name: payment.receipt_file_name ?? 'payment-receipt',
    file_type: payment.receipt_file_type ?? 'application/octet-stream',
  };
}

export async function verifyManualPayment(
  admin: AuthUser,
  id: string,
  note?: string,
) {
  return getDb().transaction(async (q) => {
    const payment = await getPaymentForUpdate(q, id);
    if (!payment) throw notFound('Payment not found.');
    if (payment.payment_mode !== 'manual') {
      throw conflict(
        'Gateway payments must be confirmed by a verified provider callback, not by manual review.',
      );
    }
    if (payment.status !== 'pending_verification') {
      throw conflict('Only payments awaiting verification can be approved.');
    }
    if (!payment.submitted_transaction_reference) {
      throw conflict('No transaction reference was submitted with this payment.');
    }
    const duplicate = await q.query<{ id: string }>(
      `SELECT id FROM payments
       WHERE lower(provider_transaction_id) = lower($1) AND id <> $2`,
      [payment.submitted_transaction_reference, id],
    );
    if (duplicate[0]) {
      throw conflict('That Easypaisa transaction reference is already attached to another payment.');
    }

    const updated = await updatePayment(q, id, {
      status: 'paid',
      provider_transaction_id: payment.submitted_transaction_reference,
      verified_by: admin.id,
      verified_at: new Date().toISOString(),
      rejection_reason: null,
      failure_reason: null,
    });
    await writePaymentEvent(q, {
      paymentId: id,
      actorId: admin.id,
      actorRole: admin.role,
      event: 'payment.verified',
      fromStatus: payment.status,
      toStatus: 'paid',
      note: note ?? null,
      metadata: {
        transactionReference: payment.submitted_transaction_reference,
        manual: true,
      },
    });
    await notification(
      q,
      payment as any,
      'Payment verified',
      `Payment ${payment.payment_reference} was verified. Your booking will continue through the laboratory workflow.`,
      'payment_paid',
    );
    await writeAudit(q, admin, 'payment.verified', 'payment', id, {
      bookingId: payment.booking_id,
      transactionReference: payment.submitted_transaction_reference,
      amount: payment.amount,
      currency: payment.currency,
      note: note ?? null,
    });
    return getPaymentDetail(q, updated!.id);
  });
}

export async function rejectManualPayment(admin: AuthUser, id: string, reason: string) {
  return getDb().transaction(async (q) => {
    const payment = await getPaymentForUpdate(q, id);
    if (!payment) throw notFound('Payment not found.');
    if (payment.payment_mode !== 'manual') {
      throw conflict('Gateway payments are controlled by the provider.');
    }
    if (payment.status !== 'pending_verification') {
      throw conflict('Only payments awaiting verification can be rejected.');
    }
    const updated = await updatePayment(q, id, {
      status: 'rejected',
      rejection_reason: reason,
    });
    await writePaymentEvent(q, {
      paymentId: id,
      actorId: admin.id,
      actorRole: admin.role,
      event: 'payment.rejected',
      fromStatus: payment.status,
      toStatus: 'rejected',
      note: reason,
    });
    await notification(
      q,
      payment as any,
      'Payment could not be verified',
      `Payment ${payment.payment_reference} was rejected. Reason: ${reason}. You can retry with the correct details.`,
      'payment_rejected',
    );
    await writeAudit(q, admin, 'payment.rejected', 'payment', id, {
      bookingId: payment.booking_id,
      reason,
      amount: payment.amount,
      currency: payment.currency,
    });
    return getPaymentDetail(q, updated!.id);
  });
}

export async function requestRefund(admin: AuthUser, id: string, reason: string) {
  return getDb().transaction(async (q) => {
    const payment = await getPaymentForUpdate(q, id);
    if (!payment) throw notFound('Payment not found.');
    if (payment.status !== 'paid') {
      throw conflict('Only a verified paid payment can enter the refund workflow.');
    }
    const updated = await updatePayment(q, id, {
      status: 'refund_pending',
      refund_reason: reason,
      refund_requested_at: new Date().toISOString(),
    });
    await writePaymentEvent(q, {
      paymentId: id,
      actorId: admin.id,
      actorRole: admin.role,
      event: 'payment.refund_requested',
      fromStatus: 'paid',
      toStatus: 'refund_pending',
      note: reason,
    });
    await notification(
      q,
      payment as any,
      'Refund requested',
      `A refund has been requested for payment ${payment.payment_reference}. It has not been completed yet.`,
      'payment_refund_pending',
    );
    await writeAudit(q, admin, 'payment.refund_requested', 'payment', id, {
      bookingId: payment.booking_id,
      reason,
      amount: payment.amount,
      currency: payment.currency,
    });
    return getPaymentDetail(q, updated!.id);
  });
}

export async function completeRefund(
  admin: AuthUser,
  id: string,
  confirmationReference: string,
  note?: string,
) {
  return getDb().transaction(async (q) => {
    const payment = await getPaymentForUpdate(q, id);
    if (!payment) throw notFound('Payment not found.');
    if (payment.status !== 'refund_pending') {
      throw conflict('Only a refund pending payment can be marked as refunded.');
    }
    const updated = await updatePayment(q, id, {
      status: 'refunded',
      refund_confirmed_reference: confirmationReference,
      refunded_at: new Date().toISOString(),
    });
    await writePaymentEvent(q, {
      paymentId: id,
      actorId: admin.id,
      actorRole: admin.role,
      event: 'payment.refund_completed',
      fromStatus: 'refund_pending',
      toStatus: 'refunded',
      note: note ?? null,
      metadata: { confirmationReference },
    });
    await notification(
      q,
      payment as any,
      'Refund recorded',
      `Refund for payment ${payment.payment_reference} has been recorded with reference ${confirmationReference}.`,
      'payment_refunded',
    );
    await writeAudit(q, admin, 'payment.refund_completed', 'payment', id, {
      bookingId: payment.booking_id,
      confirmationReference,
      note: note ?? null,
      amount: payment.amount,
      currency: payment.currency,
    });
    return getPaymentDetail(q, updated!.id);
  });
}

/**
 * Called from the booking workflow. A paid booking that is cancelled/rejected
 * moves into `refund_pending`; open payments are closed as failed. SkyLab never
 * claims money was returned without the separate, audited refund confirmation.
 */
export async function handleBookingClosed(
  q: Queryable,
  booking: { id: string; patient_id: string; reference: string },
  reason: string,
): Promise<void> {
  const paid = await markRefundPendingForBooking(q, booking.id, reason);
  for (const payment of paid) {
    await writePaymentEvent(q, {
      paymentId: payment.id,
      actorRole: 'system',
      event: 'payment.refund_requested',
      fromStatus: 'paid',
      toStatus: 'refund_pending',
      note: reason,
      metadata: { automatic: true },
    });
    await notification(
      q,
      { patient_id: booking.patient_id, booking_id: booking.id, payment_reference: payment.payment_reference },
      'Refund pending',
      `Booking ${booking.reference} was closed after payment. A refund is pending and has not yet been completed.`,
      'payment_refund_pending',
    );
  }
  const failed = await failOpenPaymentsForBooking(q, booking.id, reason);
  for (const payment of failed) {
    await writePaymentEvent(q, {
      paymentId: payment.id,
      actorRole: 'system',
      event: 'payment.closed',
      toStatus: 'failed',
      note: reason,
    });
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): void {
  if (!env.easypaisaWebhookSecret) {
    throw serviceUnavailable(
      'The Easypaisa gateway webhook secret is not configured.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
    );
  }
  if (!signature) throw unauthorized('Missing payment callback signature.');
  const provided = signature.replace(/^sha256=/i, '').trim();
  const expected = crypto
    .createHmac('sha256', env.easypaisaWebhookSecret)
    .update(rawBody)
    .digest('hex');
  if (!safeEqual(provided.toLowerCase(), expected.toLowerCase())) {
    throw unauthorized('Invalid payment callback signature.');
  }
}

export async function handleGatewayWebhook(rawBody: Buffer, signature: string | undefined) {
  if (!gatewayConfigured()) {
    throw serviceUnavailable(
      'The Easypaisa gateway is not configured on this server.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
    );
  }
  verifyWebhookSignature(rawBody, signature);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw badRequest('The payment callback body is not valid JSON.');
  }
  const parsed = gatewayWebhookSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw badRequest('The payment callback payload is invalid.', parsed.error.issues);
  }
  const payload = parsed.data;
  const payloadHash = crypto.createHash('sha256').update(rawBody).digest('hex');

  const existing = await findPaymentByReference(getDb(), payload.paymentReference);
  if (!existing) throw notFound('Payment not found for this callback.');
  if (Math.abs(Number(existing.amount) - payload.amount) > 0.009) {
    await writeAudit(getDb(), null, 'payment.callback_amount_mismatch', 'payment', existing.id, {
      expected: Number(existing.amount),
      received: payload.amount,
      currency: payload.currency,
    });
    throw conflict('The payment callback amount does not match the payment record.');
  }

  return getDb().transaction(async (q) => {
    const payment = await getPaymentForUpdate(q, existing.id);
    if (!payment) throw notFound('Payment not found for this callback.');

    const fresh = await insertGatewayEvent(q, {
      paymentId: payment.id,
      providerEventId: payload.eventId,
      eventType: payload.status,
      payloadHash,
    });
    if (!fresh) {
      return { received: true, duplicate: true, status: payment.status };
    }

    if (payment.status === 'paid') {
      return { received: true, duplicate: true, status: 'paid' };
    }
    if (['refund_pending', 'refunded'].includes(payment.status)) {
      throw conflict('This payment has already entered the refund workflow.');
    }

    if (payload.status === 'paid') {
      const transactionId = payload.transactionId || payload.paymentReference;
      const duplicateProvider = await q.query<{ id: string }>(
        `SELECT id FROM payments WHERE lower(provider_transaction_id) = lower($1) AND id <> $2`,
        [transactionId, payment.id],
      );
      if (duplicateProvider[0]) {
        throw conflict('That provider transaction reference is already attached to another payment.');
      }
      await updatePayment(q, payment.id, {
        status: 'paid',
        provider_transaction_id: transactionId,
        verified_at: new Date().toISOString(),
        verified_by: null,
        rejection_reason: null,
        failure_reason: null,
      });
      await writePaymentEvent(q, {
        paymentId: payment.id,
        actorRole: 'provider',
        event: 'payment.verified',
        fromStatus: payment.status,
        toStatus: 'paid',
        metadata: { provider: 'easypaisa', transactionId, eventId: payload.eventId },
      });
      await notification(
        q,
        payment as any,
        'Payment verified',
        `Easypaisa confirmed payment ${payment.payment_reference}. Your booking will continue through the laboratory workflow.`,
        'payment_paid',
      );
      await writeAudit(q, null, 'payment.gateway_verified', 'payment', payment.id, {
        bookingId: payment.booking_id,
        transactionId,
        amount: Number(payment.amount),
        currency: payment.currency,
        eventId: payload.eventId,
      });
      return { received: true, duplicate: false, status: 'paid' };
    }

    if (payload.status === 'failed') {
      await updatePayment(q, payment.id, {
        status: 'failed',
        failure_reason: payload.reason || 'The payment provider reported a failed transaction.',
      });
      await writePaymentEvent(q, {
        paymentId: payment.id,
        actorRole: 'provider',
        event: 'payment.failed',
        fromStatus: payment.status,
        toStatus: 'failed',
        note: payload.reason ?? null,
        metadata: { provider: 'easypaisa', eventId: payload.eventId },
      });
      await notification(
        q,
        payment as any,
        'Payment failed',
        `Easypaisa reported that payment ${payment.payment_reference} did not complete. You can retry the payment.`,
        'payment_failed',
      );
      await writeAudit(q, null, 'payment.gateway_failed', 'payment', payment.id, {
        bookingId: payment.booking_id,
        eventId: payload.eventId,
        reason: payload.reason ?? null,
      });
      return { received: true, duplicate: false, status: 'failed' };
    }

    await writePaymentEvent(q, {
      paymentId: payment.id,
      actorRole: 'provider',
      event: 'payment.provider_pending',
      fromStatus: payment.status,
      toStatus: payment.status,
      metadata: { provider: 'easypaisa', eventId: payload.eventId },
    });
    return { received: true, duplicate: false, status: payment.status };
  });
}

/**
 * Re-check a gateway payment with the merchant's configured status endpoint.
 * The endpoint is supplied by the operator (never invented here) and must
 * return the signed-bridge shape documented in docs/PAYMENTS.md.
 */
export async function verifyGatewayPayment(admin: AuthUser, id: string) {
  if (!gatewayConfigured()) {
    throw serviceUnavailable(
      'The Easypaisa gateway is not configured on this server.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
    );
  }
  const payment = await getPayment(getDb(), id);
  if (!payment) throw notFound('Payment not found.');
  if (payment.payment_mode !== 'gateway') {
    throw conflict('This is a manual transfer payment. Review the submitted proof instead.');
  }
  if (!env.easypaisaStatusUrl) {
    throw serviceUnavailable(
      'No gateway status-check URL is configured. Wait for the signed provider callback or add EASYPAISA_STATUS_URL.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
    );
  }
  const url = env.easypaisaStatusUrl.includes('{reference}')
    ? env.easypaisaStatusUrl.replace('{reference}', encodeURIComponent(payment.payment_reference))
    : `${env.easypaisaStatusUrl}${env.easypaisaStatusUrl.includes('?') ? '&' : '?'}payment_reference=${encodeURIComponent(payment.payment_reference)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...(env.easypaisaMerchantId ? { 'X-Merchant-Id': env.easypaisaMerchantId } : {}),
      },
      signal: controller.signal,
    });
  } catch {
    throw serviceUnavailable('The Easypaisa status service could not be reached.', 'PAYMENT_GATEWAY_UNAVAILABLE');
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    throw serviceUnavailable(
      `The Easypaisa status service returned HTTP ${response.status}.`,
      'PAYMENT_GATEWAY_UNAVAILABLE',
    );
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !['paid', 'failed', 'pending'].includes(String(body.status))) {
    throw serviceUnavailable('The Easypaisa status response was not understood.', 'PAYMENT_GATEWAY_UNAVAILABLE');
  }
  await writeAudit(getDb(), admin, 'payment.gateway_status_checked', 'payment', id, {
    providerStatus: body.status,
    transactionId: body.transactionId ?? null,
  });
  if (body.status === 'pending') return { status: 'pending' as const, payment };

  const eventId = `status-${payment.payment_reference}-${String(body.status)}-${String(body.transactionId ?? '')}`;
  const payload = Buffer.from(
    JSON.stringify({
      eventId,
      paymentReference: payment.payment_reference,
      status: body.status,
      transactionId: body.transactionId,
      amount: body.amount ?? payment.amount,
      currency: body.currency ?? payment.currency,
      reason: body.reason,
    }),
  );
  const result = await handleGatewayWebhook(
    payload,
    crypto.createHmac('sha256', env.easypaisaWebhookSecret!).update(payload).digest('hex'),
  );
  return { status: result.status, payment: await getPayment(getDb(), id) };
}

export { attachLatestPayments };
