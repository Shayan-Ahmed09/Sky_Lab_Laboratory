import type { Queryable, Row } from '../db/adapter';

export type PaymentFilters = {
  patientId?: string;
  search?: string;
  status?: string;
  mode?: string;
  limit: number;
  offset: number;
};

export const PAYMENT_COLUMNS = `
  p.id, p.booking_id, p.patient_id, p.payment_reference, p.provider_transaction_id,
  p.method, p.amount::float8 AS amount, p.currency, p.status, p.payment_mode,
  p.receipt_file_name, p.receipt_file_type, p.receipt_file_size,
  p.receipt_storage_path,
  p.submitted_transaction_reference, p.submitted_at, p.verified_by, p.verified_at,
  p.rejection_reason, p.failure_reason, p.gateway_checkout_url, p.gateway_reference,
  p.refund_reason, p.refund_requested_at, p.refund_confirmed_reference, p.refunded_at,
  p.created_at, p.updated_at,
  (p.receipt_storage_path IS NOT NULL) AS receipt_available
`;

export async function insertPayment(
  q: Queryable,
  data: {
    booking_id: string;
    patient_id: string;
    payment_reference: string;
    method: 'easypaisa';
    amount: number;
    currency: 'PKR';
    status: string;
    payment_mode: 'manual' | 'gateway';
    gateway_checkout_url?: string | null;
    gateway_reference?: string | null;
  },
): Promise<Row> {
  const rows = await q.query<Row>(
    `WITH inserted AS (
       INSERT INTO payments (
         booking_id, patient_id, payment_reference, method, amount, currency,
         status, payment_mode, gateway_checkout_url, gateway_reference
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *
     )
     SELECT ${PAYMENT_COLUMNS} FROM inserted p`,
    [
      data.booking_id,
      data.patient_id,
      data.payment_reference,
      data.method,
      data.amount,
      data.currency,
      data.status,
      data.payment_mode,
      data.gateway_checkout_url ?? null,
      data.gateway_reference ?? null,
    ],
  );
  return rows[0]!;
}

export async function getPayment(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(`SELECT ${PAYMENT_COLUMNS} FROM payments p WHERE p.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function getPaymentForUpdate(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT p.id, p.booking_id, p.patient_id, p.payment_reference, p.status, p.payment_mode,
            p.amount::float8 AS amount, p.currency, p.provider_transaction_id,
            p.submitted_transaction_reference, p.receipt_storage_path,
            p.receipt_file_name, p.receipt_file_type, p.receipt_file_size,
            p.gateway_checkout_url, p.gateway_reference
     FROM payments p WHERE p.id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findPaymentByReference(q: Queryable, reference: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT ${PAYMENT_COLUMNS} FROM payments p WHERE p.payment_reference = $1`,
    [reference],
  );
  return rows[0] ?? null;
}

export async function getLatestPaymentForBooking(
  q: Queryable,
  bookingId: string,
): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT ${PAYMENT_COLUMNS} FROM payments p
     WHERE p.booking_id = $1
     ORDER BY p.created_at DESC
     LIMIT 1`,
    [bookingId],
  );
  return rows[0] ?? null;
}

export async function listPayments(
  q: Queryable,
  filters: PaymentFilters,
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [];
  const conditions: string[] = [];
  if (filters.patientId) {
    params.push(filters.patientId);
    conditions.push(`p.patient_id = $${params.length}`);
  }
  if (filters.status) {
    const statuses = filters.status.split(',').map((status) => status.trim()).filter(Boolean);
    if (statuses.length) {
      params.push(statuses);
      conditions.push(`p.status = ANY($${params.length}::text[])`);
    }
  }
  if (filters.mode) {
    params.push(filters.mode);
    conditions.push(`p.payment_mode = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    conditions.push(
      `(lower(p.payment_reference) LIKE $${params.length}
        OR lower(b.reference) LIKE $${params.length}
        OR lower(coalesce(p.submitted_transaction_reference, '')) LIKE $${params.length}
        OR lower(coalesce(pr.email, '')) LIKE $${params.length}
        OR lower(b.patient_name) LIKE $${params.length})`,
    );
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await q.query<Row>(
    `SELECT ${PAYMENT_COLUMNS},
            b.reference AS booking_reference, b.status AS booking_status,
            to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
            b.patient_name, b.contact_phone, pr.email AS patient_email,
            v.full_name AS verified_by_name,
            count(*) OVER()::int AS __total
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     JOIN profiles pr ON pr.id = p.patient_id
     LEFT JOIN profiles v ON v.id = p.verified_by
     ${where}
     ORDER BY p.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, filters.offset],
  );
  let total = rows[0]?.__total ?? 0;
  if (!rows.length && filters.offset > 0) {
    const countRows = await q.query<Row>(
      `SELECT count(*)::int AS total
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       JOIN profiles pr ON pr.id = p.patient_id
       ${where}`,
      params,
    );
    total = countRows[0]?.total ?? 0;
  }
  const items = rows.map(({ __total: _total, ...payment }) => payment);
  return { items, total };
}

function publicPaymentRow(payment: Row): Row {
  const {
    receipt_storage_path: _path,
    verified_by: _verifiedBy,
    ...safe
  } = payment;
  return safe;
}

/** Attach the most recent payment to booking list rows without leaking paths. */
export async function attachLatestPayments(q: Queryable, bookings: Row[]): Promise<Row[]> {
  if (!bookings.length) return bookings;
  const placeholders = bookings.map((_, index) => `$${index + 1}`).join(',');
  const payments = await q.query<Row>(
    `SELECT DISTINCT ON (p.booking_id) ${PAYMENT_COLUMNS}
     FROM payments p
     WHERE p.booking_id IN (${placeholders})
     ORDER BY p.booking_id, p.created_at DESC`,
    bookings.map((booking) => booking.id),
  );
  const byBooking = new Map<string, Row>();
  for (const payment of payments) byBooking.set(payment.booking_id, publicPaymentRow(payment));
  return bookings.map((booking) => ({
    ...booking,
    payment: byBooking.get(booking.id) ?? null,
  }));
}

export async function getPaymentDetail(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT ${PAYMENT_COLUMNS},
            b.reference AS booking_reference, b.status AS booking_status,
            to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
            b.window_label, b.patient_name, b.contact_phone, b.address_line, b.city,
            b.assigned_collector, pr.email AS patient_email,
            pr.full_name AS patient_profile_name,
            v.full_name AS verified_by_name,
            v.email AS verified_by_email,
            (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.test_name), '[]'::jsonb)
             FROM (
               SELECT test_name, test_code, category_name, sample_type, price::float8 AS price
               FROM booking_tests WHERE booking_id = p.booking_id ORDER BY test_name
             ) t) AS tests,
            (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.created_at ASC), '[]'::jsonb)
             FROM (
               SELECT e.id, e.event, e.from_status, e.to_status, e.note, e.metadata,
                      e.actor_role, e.created_at, pr.full_name AS actor_name
               FROM payment_events e
               LEFT JOIN profiles pr ON pr.id = e.actor_id
               WHERE e.payment_id = p.id
               ORDER BY e.created_at ASC
             ) e) AS events
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     JOIN profiles pr ON pr.id = p.patient_id
     LEFT JOIN profiles v ON v.id = p.verified_by
     WHERE p.id = $1`,
    [id],
  );
  const payment = rows[0];
  if (!payment) return null;
  return { ...publicPaymentRow(payment), tests: payment.tests ?? [], events: payment.events ?? [] };
}

export async function updatePayment(
  q: Queryable,
  id: string,
  fields: Record<string, unknown>,
): Promise<Row | null> {
  const allowed = new Set([
    'status',
    'provider_transaction_id',
    'submitted_transaction_reference',
    'submitted_at',
    'receipt_storage_path',
    'receipt_file_name',
    'receipt_file_type',
    'receipt_file_size',
    'verified_by',
    'verified_at',
    'rejection_reason',
    'failure_reason',
    'gateway_checkout_url',
    'gateway_reference',
    'refund_reason',
    'refund_requested_at',
    'refund_confirmed_reference',
    'refunded_at',
  ]);
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (!allowed.has(key) || value === undefined) continue;
    params.push(value);
    sets.push(`${key} = $${params.length}`);
  }
  if (!sets.length) return null;
  params.push(id);
  const rows = await q.query<Row>(
    `WITH updated AS (
       UPDATE payments SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *
     )
     SELECT ${PAYMENT_COLUMNS} FROM updated p`,
    params,
  );
  return rows[0] ?? null;
}

export async function writePaymentEvent(
  q: Queryable,
  input: {
    paymentId: string;
    actorId?: string | null;
    actorRole?: string | null;
    event: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    note?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await q.query(
    `INSERT INTO payment_events
       (payment_id, actor_id, actor_role, event, from_status, to_status, note, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [
      input.paymentId,
      input.actorId ?? null,
      input.actorRole ?? null,
      input.event,
      input.fromStatus ?? null,
      input.toStatus ?? null,
      input.note ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
}

export async function listPaymentEvents(q: Queryable, paymentId: string): Promise<Row[]> {
  return q.query<Row>(
    `SELECT e.id, e.event, e.from_status, e.to_status, e.note, e.metadata,
            e.actor_role, e.created_at, pr.full_name AS actor_name
     FROM payment_events e
     LEFT JOIN profiles pr ON pr.id = e.actor_id
     WHERE e.payment_id = $1
     ORDER BY e.created_at ASC`,
    [paymentId],
  );
}

export async function insertGatewayEvent(
  q: Queryable,
  input: { paymentId: string; providerEventId: string; eventType: string; payloadHash: string },
): Promise<boolean> {
  const rows = await q.query<Row>(
    `INSERT INTO payment_gateway_events (payment_id, provider_event_id, event_type, payload_hash)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (provider_event_id) DO NOTHING
     RETURNING id`,
    [input.paymentId, input.providerEventId, input.eventType, input.payloadHash],
  );
  return Boolean(rows[0]);
}

export async function paymentMetrics(q: Queryable): Promise<Row> {
  const rows = await q.query<Row>(
    `SELECT
       count(*)::int AS total_records,
       count(*) FILTER (WHERE status = 'paid')::int AS verified_payments,
       count(*) FILTER (WHERE status = 'pending_verification')::int AS awaiting_verification,
       count(*) FILTER (WHERE status IN ('failed', 'rejected'))::int AS failed_payments,
       count(*) FILTER (WHERE status = 'refund_pending')::int AS refunds_pending,
       coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0)::float8 AS total_collected,
       coalesce(sum(amount) FILTER (WHERE status IN ('refund_pending', 'refunded')), 0)::float8
         AS refund_volume,
       (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.count DESC), '[]'::jsonb)
        FROM (
          SELECT status, count(*)::int AS count FROM payments GROUP BY status ORDER BY count DESC
        ) s) AS status_counts,
       (SELECT coalesce(jsonb_agg(to_jsonb(day) ORDER BY day.date), '[]'::jsonb)
        FROM (
          SELECT to_char(created_at, 'YYYY-MM-DD') AS date, count(*)::int AS count,
                 coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0)::float8 AS collected
          FROM payments
          WHERE created_at >= now() - interval '14 days'
          GROUP BY 1 ORDER BY 1
        ) day) AS activity
     FROM payments`,
  );
  return {
    ...rows[0],
    status_counts: rows[0]?.status_counts ?? [],
    activity: rows[0]?.activity ?? [],
  };
}

export async function markRefundPendingForBooking(
  q: Queryable,
  bookingId: string,
  reason: string,
): Promise<Row[]> {
  return q.query<Row>(
    `UPDATE payments
     SET status = 'refund_pending', refund_reason = $2, refund_requested_at = now()
     WHERE booking_id = $1 AND status = 'paid'
     RETURNING id, patient_id, payment_reference, amount::float8 AS amount`,
    [bookingId, reason],
  );
}

export async function failOpenPaymentsForBooking(
  q: Queryable,
  bookingId: string,
  reason: string,
): Promise<Row[]> {
  return q.query<Row>(
    `UPDATE payments
     SET status = 'failed', failure_reason = $2
     WHERE booking_id = $1 AND status IN ('unpaid', 'initiated', 'pending_verification')
     RETURNING id, patient_id, payment_reference`,
    [bookingId, reason],
  );
}

export async function paymentReferenceExists(q: Queryable, reference: string): Promise<boolean> {
  const rows = await q.query<Row>('SELECT id FROM payments WHERE payment_reference = $1', [reference]);
  return Boolean(rows[0]);
}

export async function submittedReferenceExists(
  q: Queryable,
  reference: string,
  excludeId: string,
): Promise<boolean> {
  const rows = await q.query<Row>(
    'SELECT id FROM payments WHERE lower(submitted_transaction_reference) = lower($1) AND id <> $2',
    [reference, excludeId],
  );
  return Boolean(rows[0]);
}
