import type { Queryable, Row } from '../db/adapter';
import { PAYMENT_COLUMNS } from './payments.repo';

export type BookingFilters = {
  patientId?: string;
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  category?: string;
  limit: number;
  offset: number;
};

export async function referenceExists(q: Queryable, reference: string): Promise<boolean> {
  const rows = await q.query<Row>('SELECT id FROM bookings WHERE reference = $1', [reference]);
  return Boolean(rows[0]);
}

export async function insertBooking(
  q: Queryable,
  data: {
    id?: string;
    reference: string;
    patient_id: string;
    slot_id: string;
    collection_date: string;
    window_label: string;
    window_start: string;
    window_end: string;
    patient_name: string;
    contact_phone: string;
    address_line: string;
    city: string;
    date_of_birth: string | null;
    emergency_contact?: string | null;
    notes?: string | null;
    status: string;
  },
): Promise<Row> {
  const rows = await q.query<Row>(
    `INSERT INTO bookings (
      id, reference, patient_id, slot_id, collection_date, window_label, window_start, window_end,
      patient_name, contact_phone, address_line, city, date_of_birth, emergency_contact, notes, status
    ) VALUES (
      COALESCE($1::uuid, gen_random_uuid()), $2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16
    ) RETURNING *`,
    [
      data.id ?? null,
      data.reference,
      data.patient_id,
      data.slot_id,
      data.collection_date,
      data.window_label,
      data.window_start,
      data.window_end,
      data.patient_name,
      data.contact_phone,
      data.address_line,
      data.city,
      data.date_of_birth,
      data.emergency_contact ?? null,
      data.notes ?? null,
      data.status,
    ],
  );
  return rows[0]!;
}

export async function insertBookingTests(
  q: Queryable,
  bookingId: string,
  tests: Row[],
): Promise<void> {
  if (!tests.length) return;
  const params: unknown[] = [];
  const rows = tests.map((test) => {
    const start = params.length;
    params.push(
      bookingId,
      test.id,
      test.test_code,
      test.name,
      test.category_name,
      test.sample_type,
      test.fasting_required,
      test.fasting_hours,
      test.preparation_instructions,
      test.price,
    );
    const placeholders = Array.from({ length: 10 }, (_, index) => `$${start + index + 1}`).join(',');
    return `(${placeholders})`;
  });
  await q.query(
    `INSERT INTO booking_tests (
       booking_id, test_id, test_code, test_name, category_name, sample_type,
       fasting_required, fasting_hours, preparation_instructions, price
     ) VALUES ${rows.join(', ')}
     ON CONFLICT (booking_id, test_id) DO NOTHING`,
    params,
  );
}

export async function addStatusHistory(
  q: Queryable,
  input: {
    bookingId: string;
    fromStatus: string | null;
    toStatus: string;
    actorId: string | null;
    actorRole: string | null;
    note?: string | null;
  },
): Promise<void> {
  await q.query(
    `INSERT INTO booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [input.bookingId, input.fromStatus, input.toStatus, input.actorId, input.actorRole, input.note ?? null],
  );
}

export async function listBookings(
  q: Queryable,
  filters: BookingFilters,
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [];
  const conditions: string[] = [];
  if (filters.patientId) {
    params.push(filters.patientId);
    conditions.push(`b.patient_id = $${params.length}`);
  }
  if (filters.status) {
    const statuses = filters.status.split(',').map((status) => status.trim());
    params.push(statuses);
    conditions.push(`b.status = ANY($${params.length}::text[])`);
  }
  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    conditions.push(`b.collection_date >= $${params.length}::date`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    conditions.push(`b.collection_date <= $${params.length}::date`);
  }
  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    conditions.push(
      `(lower(b.reference) LIKE $${params.length} OR lower(b.patient_name) LIKE $${params.length}
        OR lower(p.email) LIKE $${params.length} OR b.contact_phone LIKE $${params.length})`,
    );
  }
  if (filters.category) {
    params.push(filters.category.toLowerCase());
    conditions.push(`EXISTS (
      SELECT 1 FROM booking_tests bt JOIN lab_tests lt ON lt.id = bt.test_id
      JOIN test_categories tc ON tc.id = lt.category_id
      WHERE bt.booking_id = b.id AND (lower(tc.slug) = $${params.length} OR tc.id::text = $${params.length})
    )`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await q.query<Row>(
    `SELECT b.id, b.reference, b.status, to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
            b.window_label, b.created_at, b.updated_at, b.patient_id, b.patient_name,
            b.contact_phone, b.city, b.assigned_collector, p.email AS patient_email,
            (SELECT coalesce(sum(bt.price), 0)::float8 FROM booking_tests bt
             WHERE bt.booking_id = b.id) AS subtotal,
            (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.test_name), '[]'::jsonb)
             FROM (
               SELECT bt.test_name, bt.test_code, bt.category_name, bt.sample_type,
                      bt.fasting_required, bt.fasting_hours::float8 AS fasting_hours
               FROM booking_tests bt WHERE bt.booking_id = b.id ORDER BY bt.test_name
             ) t) AS tests,
            (SELECT to_jsonb(pay) - 'receipt_storage_path' - 'verified_by'
             FROM (
               SELECT ${PAYMENT_COLUMNS}
               FROM payments p WHERE p.booking_id = b.id
               ORDER BY p.created_at DESC LIMIT 1
             ) pay) AS payment,
            count(*) OVER()::int AS __total
     FROM bookings b JOIN profiles p ON p.id = b.patient_id
     ${where}
     ORDER BY b.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, filters.offset],
  );
  let total = rows[0]?.__total ?? 0;
  if (!rows.length && filters.offset > 0) {
    const countRows = await q.query<Row>(
      `SELECT count(*)::int AS total FROM bookings b JOIN profiles p ON p.id = b.patient_id ${where}`,
      params,
    );
    total = countRows[0]?.total ?? 0;
  }
  const items = rows.map(({ __total: _total, ...booking }) => ({
    ...booking,
    tests: booking.tests ?? [],
    payment: booking.payment ?? null,
  }));
  return { items, total };
}

export async function attachTests(q: Queryable, bookings: Row[]): Promise<Row[]> {
  if (!bookings.length) return bookings;
  const placeholders = bookings.map((_, index) => `$${index + 1}`).join(',');
  const tests = await q.query<Row>(
    `SELECT booking_id, test_name, test_code, category_name, sample_type, fasting_required,
            fasting_hours::float8 AS fasting_hours
     FROM booking_tests WHERE booking_id IN (${placeholders})
     ORDER BY test_name`,
    bookings.map((booking) => booking.id),
  );
  const grouped = new Map<string, Row[]>();
  for (const test of tests) {
    const list = grouped.get(test.booking_id) ?? [];
    list.push(test);
    grouped.set(test.booking_id, list);
  }
  return bookings.map((booking) => ({ ...booking, tests: grouped.get(booking.id) ?? [] }));
}

export async function getBookingDetail(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT b.id, b.reference, b.patient_id, b.slot_id, b.status,
            to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
            b.window_label, to_char(b.window_start, 'HH24:MI') AS window_start,
            to_char(b.window_end, 'HH24:MI') AS window_end,
            b.patient_name, b.contact_phone, b.address_line, b.city,
            to_char(b.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
            b.emergency_contact, b.notes, b.assigned_collector, b.admin_notes,
            b.rejection_reason, b.cancellation_reason, b.approved_at, b.completed_at,
            b.created_at, b.updated_at,
            p.email AS patient_email, p.full_name AS patient_profile_name, p.avatar_url,
            d.phone AS patient_profile_phone,
            s.label AS slot_label, s.capacity AS slot_capacity,
            (SELECT coalesce(sum(bt.price), 0)::float8 FROM booking_tests bt
             WHERE bt.booking_id = b.id) AS subtotal,
            (SELECT to_jsonb(pay) - 'receipt_storage_path' - 'verified_by'
             FROM (
               SELECT ${PAYMENT_COLUMNS}
               FROM payments p WHERE p.booking_id = b.id
               ORDER BY p.created_at DESC LIMIT 1
             ) pay) AS payment,
            (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.test_name), '[]'::jsonb)
             FROM (
               SELECT bt.id, bt.test_id, bt.test_code, bt.test_name, bt.category_name, bt.sample_type,
                      bt.fasting_required, bt.fasting_hours::float8 AS fasting_hours,
                      bt.preparation_instructions, bt.price::float8 AS price
               FROM booking_tests bt WHERE bt.booking_id = b.id ORDER BY bt.test_name
             ) t) AS tests,
            (SELECT coalesce(jsonb_agg(to_jsonb(h) ORDER BY h.created_at ASC), '[]'::jsonb)
             FROM (
               SELECT h.id, h.from_status, h.to_status, h.actor_role, h.note, h.created_at,
                      p.full_name AS actor_name
               FROM booking_status_history h LEFT JOIN profiles p ON p.id = h.actor_id
               WHERE h.booking_id = b.id ORDER BY h.created_at ASC
             ) h) AS history,
            (SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.version DESC), '[]'::jsonb)
             FROM (
               SELECT r.id, r.version, r.status, r.file_name, r.file_type, r.created_at, r.published_at
               FROM reports r WHERE r.booking_id = b.id ORDER BY r.version DESC
             ) r) AS reports
     FROM bookings b
     JOIN profiles p ON p.id = b.patient_id
     LEFT JOIN patient_details d ON d.patient_id = b.patient_id
     LEFT JOIN collection_slots s ON s.id = b.slot_id
     WHERE b.id = $1`,
    [id],
  );
  const booking = rows[0];
  if (!booking) return null;
  return {
    ...booking,
    tests: booking.tests ?? [],
    history: booking.history ?? [],
    reports: booking.reports ?? [],
    payment: booking.payment ?? null,
  };
}

export async function getBookingForUpdate(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT id, reference, patient_id, slot_id, status, collection_date::text AS collection_date,
            window_label, patient_name, contact_phone, address_line, city, date_of_birth::text AS date_of_birth
     FROM bookings WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

export async function updateBooking(
  q: Queryable,
  id: string,
  fields: Record<string, unknown>,
): Promise<Row | null> {
  const allowed = new Set([
    'status',
    'slot_id',
    'collection_date',
    'window_label',
    'window_start',
    'window_end',
    'assigned_collector',
    'admin_notes',
    'rejection_reason',
    'cancellation_reason',
    'cancelled_by',
    'approved_at',
    'completed_at',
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
    `UPDATE bookings SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`,
    params,
  );
  if (!rows[0]) return null;
  return getBookingDetail(q, id);
}

export async function setBookingStatus(
  q: Queryable,
  id: string,
  status: string,
  extra: { completed_at?: string | null; cancellation_reason?: string | null; cancelled_by?: string | null } = {},
): Promise<Row | null> {
  const fields: Record<string, unknown> = { status };
  if (status === 'completed') fields.completed_at = extra.completed_at ?? new Date().toISOString();
  if (extra.cancellation_reason !== undefined) fields.cancellation_reason = extra.cancellation_reason;
  if (extra.cancelled_by !== undefined) fields.cancelled_by = extra.cancelled_by;
  return updateBooking(q, id, fields);
}

export async function findPublishedReportForBooking(q: Queryable, bookingId: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    "SELECT id, version FROM reports WHERE booking_id = $1 AND status = 'published' LIMIT 1",
    [bookingId],
  );
  return rows[0] ?? null;
}
