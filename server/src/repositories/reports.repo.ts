import type { Queryable, Row } from '../db/adapter';

export async function nextReportVersion(q: Queryable, bookingId: string): Promise<number> {
  const rows = await q.query<Row>(
    'SELECT COALESCE(max(version), 0)::int AS version FROM reports WHERE booking_id = $1',
    [bookingId],
  );
  return Number(rows[0]?.version ?? 0) + 1;
}

export async function insertReport(
  q: Queryable,
  input: {
    booking_id: string;
    patient_id: string;
    version: number;
    storage_path: string;
    file_name: string;
    file_type: string;
    file_size: number;
    uploaded_by: string;
  },
): Promise<Row> {
  const rows = await q.query<Row>(
    `INSERT INTO reports
      (booking_id, patient_id, version, status, storage_path, file_name, file_type, file_size, uploaded_by)
     VALUES ($1,$2,$3,'uploaded',$4,$5,$6,$7,$8)
     RETURNING *`,
    [
      input.booking_id,
      input.patient_id,
      input.version,
      input.storage_path,
      input.file_name,
      input.file_type,
      input.file_size,
      input.uploaded_by,
    ],
  );
  return rows[0]!;
}

export async function getReport(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT r.id, r.booking_id, r.patient_id, r.version, r.status, r.storage_path, r.file_name,
            r.file_type, r.file_size, r.ai_draft, r.ai_approved, r.ai_provider, r.ai_model,
            r.ai_generated_at, r.uploaded_by, r.reviewed_by, r.published_at, r.created_at, r.updated_at,
            b.reference AS booking_reference, b.status AS booking_status,
            to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date, b.window_label,
            p.full_name AS patient_name, p.email AS patient_email
     FROM reports r
     JOIN bookings b ON b.id = r.booking_id
     JOIN profiles p ON p.id = r.patient_id
     WHERE r.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function getReportDetail(q: Queryable, id: string): Promise<Row | null> {
  const report = await getReport(q, id);
  if (!report) return null;
  return {
    ...report,
    results: await getResultItems(q, id),
  };
}

export async function getResultItems(q: Queryable, reportId: string): Promise<Row[]> {
  return q.query<Row>(
    `SELECT id, parameter_name, test_name, value_numeric::float8 AS value_numeric, value_text,
            unit, reference_min::float8 AS reference_min, reference_max::float8 AS reference_max,
            reference_text, flag, comment, sort_order
     FROM report_result_items WHERE report_id = $1 ORDER BY sort_order, parameter_name`,
    [reportId],
  );
}

export async function replaceResultItems(
  q: Queryable,
  reportId: string,
  items: Array<{
    parameter_name: string;
    test_name?: string | null;
    value_numeric?: number | null;
    value_text?: string | null;
    unit?: string | null;
    reference_min?: number | null;
    reference_max?: number | null;
    reference_text?: string | null;
    flag: 'low' | 'normal' | 'high' | 'unknown';
    comment?: string | null;
  }>,
): Promise<void> {
  await q.query('DELETE FROM report_result_items WHERE report_id = $1', [reportId]);
  let order = 0;
  for (const item of items) {
    await q.query(
      `INSERT INTO report_result_items
        (report_id, parameter_name, test_name, value_numeric, value_text, unit,
         reference_min, reference_max, reference_text, flag, comment, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        reportId,
        item.parameter_name,
        item.test_name ?? null,
        item.value_numeric ?? null,
        item.value_text ?? null,
        item.unit ?? null,
        item.reference_min ?? null,
        item.reference_max ?? null,
        item.reference_text ?? null,
        item.flag,
        item.comment ?? null,
        order,
      ],
    );
    order += 1;
  }
}

export async function updateReportFields(
  q: Queryable,
  id: string,
  fields: {
    status?: string;
    ai_draft?: unknown;
    ai_approved?: unknown;
    ai_provider?: string | null;
    ai_model?: string | null;
    ai_generated_at?: string | null;
    reviewed_by?: string | null;
    published_at?: string | null;
  },
): Promise<Row | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    params.push(key.startsWith('ai_') && key !== 'ai_provider' && key !== 'ai_model' && key !== 'ai_generated_at'
      ? JSON.stringify(value)
      : value);
    sets.push(`${key} = $${params.length}${key === 'ai_draft' || key === 'ai_approved' ? '::jsonb' : ''}`);
  }
  if (!sets.length) return getReport(q, id);
  params.push(id);
  const rows = await q.query<Row>(
    `UPDATE reports SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`,
    params,
  );
  return rows[0] ? getReport(q, id) : null;
}

export async function supersedePreviousReports(
  q: Queryable,
  bookingId: string,
  keepReportId: string,
): Promise<void> {
  await q.query(
    `UPDATE reports SET status = 'superseded'
     WHERE booking_id = $1 AND id <> $2 AND status = 'published'`,
    [bookingId, keepReportId],
  );
}

export async function listPatientReports(
  q: Queryable,
  patientId: string,
  filters: { search?: string; category?: string; dateFrom?: string; dateTo?: string; limit: number; offset: number },
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [patientId];
  const conditions = ["r.patient_id = $1", "r.status = 'published'"];
  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    conditions.push(
      `(lower(b.reference) LIKE $${params.length} OR lower(r.file_name) LIKE $${params.length}
        OR EXISTS (SELECT 1 FROM booking_tests bt WHERE bt.booking_id = b.id AND lower(bt.test_name) LIKE $${params.length}))`,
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
  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    conditions.push(`b.collection_date >= $${params.length}::date`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    conditions.push(`b.collection_date <= $${params.length}::date`);
  }
  const where = conditions.join(' AND ');
  const countRows = await q.query<Row>(
    `SELECT count(*)::int AS total FROM reports r JOIN bookings b ON b.id = r.booking_id WHERE ${where}`,
    params,
  );
  const items = await q.query<Row>(
    `SELECT r.id, r.version, r.file_name, r.file_type, r.file_size, r.status,
            to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
            r.published_at, r.created_at, r.booking_id, b.reference AS booking_reference,
            r.ai_approved IS NOT NULL AS has_ai_explanation,
            (SELECT count(*)::int FROM report_result_items i WHERE i.report_id = r.id) AS result_count
     FROM reports r JOIN bookings b ON b.id = r.booking_id
     WHERE ${where}
     ORDER BY r.published_at DESC NULLS LAST
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, filters.offset],
  );
  return { items: await attachReportTests(q, items), total: countRows[0]?.total ?? 0 };
}

export async function attachReportTests(q: Queryable, reports: Row[]): Promise<Row[]> {
  if (!reports.length) return reports;
  const placeholders = reports.map((_, index) => `$${index + 1}`).join(',');
  const tests = await q.query<Row>(
    `SELECT booking_id, test_name, category_name FROM booking_tests
     WHERE booking_id IN (${placeholders}) ORDER BY test_name`,
    reports.map((report) => report.booking_id),
  );
  const grouped = new Map<string, Row[]>();
  for (const test of tests) {
    const list = grouped.get(test.booking_id) ?? [];
    list.push(test);
    grouped.set(test.booking_id, list);
  }
  return reports.map((report) => ({
    ...report,
    test_names: (grouped.get(report.booking_id) ?? []).map((test) => test.test_name),
    categories: [...new Set((grouped.get(report.booking_id) ?? []).map((test) => test.category_name))],
  }));
}

export async function listAdminReports(
  q: Queryable,
  filters: { status?: string; search?: string; limit: number; offset: number },
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [];
  const conditions: string[] = [];
  if (filters.status) {
    params.push(filters.status);
    conditions.push(`r.status = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    conditions.push(
      `(lower(b.reference) LIKE $${params.length} OR lower(p.full_name) LIKE $${params.length}
        OR lower(r.file_name) LIKE $${params.length})`,
    );
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRows = await q.query<Row>(
    `SELECT count(*)::int AS total FROM reports r
     JOIN bookings b ON b.id = r.booking_id JOIN profiles p ON p.id = r.patient_id ${where}`,
    params,
  );
  const items = await q.query<Row>(
    `SELECT r.id, r.version, r.status, r.file_name, r.file_size, r.published_at, r.created_at,
            r.booking_id, b.reference AS booking_reference, b.status AS booking_status,
            p.full_name AS patient_name, p.email AS patient_email,
            r.ai_draft IS NOT NULL AS has_ai_draft, r.ai_approved IS NOT NULL AS has_ai_approved
     FROM reports r
     JOIN bookings b ON b.id = r.booking_id
     JOIN profiles p ON p.id = r.patient_id
     ${where}
     ORDER BY r.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, filters.offset],
  );
  return { items, total: countRows[0]?.total ?? 0 };
}

export async function setReportStatus(q: Queryable, id: string, status: string): Promise<void> {
  await q.query('UPDATE reports SET status = $1 WHERE id = $2', [status, id]);
}

export async function listReportsByPatient(q: Queryable, patientId: string): Promise<Row[]> {
  return q.query<Row>(
    `SELECT r.id, r.version, r.status, r.file_name, r.published_at, b.reference
     FROM reports r JOIN bookings b ON b.id = r.booking_id
     WHERE r.patient_id = $1 ORDER BY r.created_at DESC`,
    [patientId],
  );
}
