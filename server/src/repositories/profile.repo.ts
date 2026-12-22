import type { Queryable, Row } from '../db/adapter';

export async function findProfileById(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>('SELECT * FROM profiles WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function getProfileWithDetails(q: Queryable, id: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT p.id, p.full_name, p.email, p.role, p.avatar_url, p.is_active, p.created_at,
            d.phone, d.date_of_birth::text AS date_of_birth, d.address_line, d.city, d.emergency_contact
     FROM profiles p
     LEFT JOIN patient_details d ON d.patient_id = p.id
     WHERE p.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function updateProfileName(q: Queryable, id: string, fullName: string): Promise<void> {
  await q.query('UPDATE profiles SET full_name = $1 WHERE id = $2', [fullName, id]);
}

export async function upsertPatientDetails(
  q: Queryable,
  patientId: string,
  details: {
    phone?: string | null;
    date_of_birth?: string | null;
    address_line?: string | null;
    city?: string | null;
    emergency_contact?: string | null;
  },
): Promise<void> {
  const provided: Record<string, unknown> = {};
  for (const key of ['phone', 'date_of_birth', 'address_line', 'city', 'emergency_contact'] as const) {
    if (details[key] !== undefined) provided[key] = details[key] ?? null;
  }
  await q.query(
    `INSERT INTO patient_details (patient_id, phone, date_of_birth, address_line, city, emergency_contact)
     VALUES (
       $1,
       CASE WHEN $2::jsonb ? 'phone' THEN $2::jsonb->>'phone' ELSE NULL END,
       CASE WHEN $2::jsonb ? 'date_of_birth' THEN ($2::jsonb->>'date_of_birth')::date ELSE NULL END,
       CASE WHEN $2::jsonb ? 'address_line' THEN $2::jsonb->>'address_line' ELSE NULL END,
       CASE WHEN $2::jsonb ? 'city' THEN $2::jsonb->>'city' ELSE NULL END,
       CASE WHEN $2::jsonb ? 'emergency_contact' THEN $2::jsonb->>'emergency_contact' ELSE NULL END
     )
     ON CONFLICT (patient_id) DO UPDATE SET
       phone = CASE WHEN $2::jsonb ? 'phone' THEN EXCLUDED.phone ELSE patient_details.phone END,
       date_of_birth = CASE WHEN $2::jsonb ? 'date_of_birth' THEN EXCLUDED.date_of_birth ELSE patient_details.date_of_birth END,
       address_line = CASE WHEN $2::jsonb ? 'address_line' THEN EXCLUDED.address_line ELSE patient_details.address_line END,
       city = CASE WHEN $2::jsonb ? 'city' THEN EXCLUDED.city ELSE patient_details.city END,
       emergency_contact = CASE WHEN $2::jsonb ? 'emergency_contact' THEN EXCLUDED.emergency_contact ELSE patient_details.emergency_contact END`,
    [patientId, JSON.stringify(provided)],
  );
}

export async function listPatients(
  q: Queryable,
  options: {
    search?: string;
    city?: string;
    status?: 'active' | 'inactive';
    limit: number;
    offset: number;
  },
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [];
  const conditions: string[] = ["p.role = 'patient'"];
  if (options.search) {
    params.push(`%${options.search.toLowerCase()}%`);
    conditions.push(
      `(lower(p.full_name) LIKE $${params.length} OR lower(p.email) LIKE $${params.length} OR d.phone LIKE $${params.length})`,
    );
  }
  if (options.city) {
    params.push(options.city.toLowerCase());
    conditions.push(`lower(coalesce(d.city, '')) = $${params.length}`);
  }
  if (options.status) {
    params.push(options.status === 'active');
    conditions.push(`p.is_active = $${params.length}`);
  }
  const where = conditions.join(' AND ');
  const rows = await q.query<Row>(
    `SELECT p.id, p.full_name, p.email, p.created_at, p.is_active,
            d.phone, d.date_of_birth::text AS date_of_birth, d.city,
            (SELECT count(*)::int FROM bookings b WHERE b.patient_id = p.id) AS bookings_count,
            (SELECT count(*)::int FROM reports r WHERE r.patient_id = p.id AND r.status = 'published') AS published_reports,
            (SELECT max(b.created_at) FROM bookings b WHERE b.patient_id = p.id) AS last_booking_at,
            count(*) OVER()::int AS __total
     FROM profiles p
     LEFT JOIN patient_details d ON d.patient_id = p.id
     WHERE ${where}
     ORDER BY p.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, options.limit, options.offset],
  );
  let total = rows[0]?.__total ?? 0;
  if (!rows.length && options.offset > 0) {
    const countRows = await q.query<Row>(
      `SELECT count(*)::int AS total FROM profiles p
       LEFT JOIN patient_details d ON d.patient_id = p.id
       WHERE ${where}`,
      params,
    );
    total = countRows[0]?.total ?? 0;
  }
  const items = rows.map(({ __total: _total, ...patient }) => patient);
  return { items, total };
}

export async function listPatientCities(q: Queryable): Promise<string[]> {
  const rows = await q.query<Row>(
    `SELECT DISTINCT trim(d.city) AS city
     FROM patient_details d JOIN profiles p ON p.id = d.patient_id
     WHERE p.role = 'patient' AND d.city IS NOT NULL AND trim(d.city) <> ''
     ORDER BY city`,
  );
  return rows.map((row) => String(row.city));
}

export async function getPatientOverview(q: Queryable, patientId: string): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT p.id, p.full_name, p.email, p.created_at, p.is_active,
            d.phone, d.date_of_birth::text AS date_of_birth,
            d.address_line, d.city, d.emergency_contact,
            (SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.created_at DESC), '[]'::jsonb)
             FROM (
               SELECT id, reference, status, collection_date::text AS collection_date, window_label, created_at
               FROM bookings WHERE patient_id = p.id ORDER BY created_at DESC LIMIT 10
             ) b) AS bookings,
            (SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.published_at DESC), '[]'::jsonb)
             FROM (
               SELECT r.id, r.version, r.file_name, r.published_at, b.reference
               FROM reports r JOIN bookings b ON b.id = r.booking_id
               WHERE r.patient_id = p.id AND r.status = 'published'
               ORDER BY r.published_at DESC LIMIT 10
             ) r) AS reports
     FROM profiles p LEFT JOIN patient_details d ON d.patient_id = p.id
     WHERE p.id = $1 AND p.role = 'patient'`,
    [patientId],
  );
  const overview = rows[0];
  if (!overview) return null;
  return { ...overview, bookings: overview.bookings ?? [], reports: overview.reports ?? [] };
}

export async function updatePatientActive(
  q: Queryable,
  patientId: string,
  isActive: boolean,
): Promise<boolean> {
  const rows = await q.query<Row>(
    "UPDATE profiles SET is_active = $1 WHERE id = $2 AND role = 'patient' RETURNING id",
    [isActive, patientId],
  );
  return Boolean(rows[0]);
}
