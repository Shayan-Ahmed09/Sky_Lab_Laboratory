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
  const existing = await q.query<Row>('SELECT * FROM patient_details WHERE patient_id = $1', [patientId]);
  const current = existing[0] ?? {};
  const merged = {
    phone: details.phone !== undefined ? details.phone : current.phone ?? null,
    date_of_birth:
      details.date_of_birth !== undefined ? details.date_of_birth : current.date_of_birth ?? null,
    address_line: details.address_line !== undefined ? details.address_line : current.address_line ?? null,
    city: details.city !== undefined ? details.city : current.city ?? null,
    emergency_contact:
      details.emergency_contact !== undefined ? details.emergency_contact : current.emergency_contact ?? null,
  };
  await q.query(
    `INSERT INTO patient_details (patient_id, phone, date_of_birth, address_line, city, emergency_contact)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (patient_id) DO UPDATE SET
       phone = EXCLUDED.phone,
       date_of_birth = EXCLUDED.date_of_birth,
       address_line = EXCLUDED.address_line,
       city = EXCLUDED.city,
       emergency_contact = EXCLUDED.emergency_contact`,
    [
      patientId,
      merged.phone,
      merged.date_of_birth,
      merged.address_line,
      merged.city,
      merged.emergency_contact,
    ],
  );
}

export async function listPatients(
  q: Queryable,
  options: { search?: string; limit: number; offset: number },
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [];
  const conditions: string[] = ["p.role = 'patient'"];
  if (options.search) {
    params.push(`%${options.search.toLowerCase()}%`);
    conditions.push(
      `(lower(p.full_name) LIKE $${params.length} OR lower(p.email) LIKE $${params.length} OR d.phone LIKE $${params.length})`,
    );
  }
  const where = conditions.join(' AND ');
  const countRows = await q.query<Row>(
    `SELECT count(*)::int AS total FROM profiles p
     LEFT JOIN patient_details d ON d.patient_id = p.id
     WHERE ${where}`,
    params,
  );
  const items = await q.query<Row>(
    `SELECT p.id, p.full_name, p.email, p.created_at, p.is_active,
            d.phone, d.date_of_birth::text AS date_of_birth, d.city,
            (SELECT count(*)::int FROM bookings b WHERE b.patient_id = p.id) AS bookings_count,
            (SELECT count(*)::int FROM reports r WHERE r.patient_id = p.id AND r.status = 'published') AS published_reports,
            (SELECT max(b.created_at) FROM bookings b WHERE b.patient_id = p.id) AS last_booking_at
     FROM profiles p
     LEFT JOIN patient_details d ON d.patient_id = p.id
     WHERE ${where}
     ORDER BY p.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, options.limit, options.offset],
  );
  return { items, total: countRows[0]?.total ?? 0 };
}

export async function getPatientOverview(q: Queryable, patientId: string): Promise<Row | null> {
  const profile = await q.query<Row>(
    `SELECT p.id, p.full_name, p.email, p.created_at, d.phone, d.date_of_birth::text AS date_of_birth,
            d.address_line, d.city
     FROM profiles p LEFT JOIN patient_details d ON d.patient_id = p.id
     WHERE p.id = $1 AND p.role = 'patient'`,
    [patientId],
  );
  if (!profile[0]) return null;
  const bookings = await q.query<Row>(
    `SELECT id, reference, status, collection_date::text AS collection_date, window_label, created_at
     FROM bookings WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 10`,
    [patientId],
  );
  const reports = await q.query<Row>(
    `SELECT r.id, r.version, r.file_name, r.published_at, b.reference
     FROM reports r JOIN bookings b ON b.id = r.booking_id
     WHERE r.patient_id = $1 AND r.status = 'published'
     ORDER BY r.published_at DESC LIMIT 10`,
    [patientId],
  );
  return { ...profile[0], bookings, reports };
}
