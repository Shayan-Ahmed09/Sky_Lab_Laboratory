import type { Queryable, Row } from '../db/adapter';
import { todayInAppTz } from '../lib/time';

export async function patientDashboardCounts(q: Queryable, patientId: string): Promise<Row> {
  const today = todayInAppTz();
  // All dashboard pieces are independent; issue them together to keep
  // dashboard latency to roughly one database round-trip.
  const [rows, latestReport, latestBooking, activeBooking] = await Promise.all([
    q.query<Row>(
      `SELECT
         (SELECT count(*)::int FROM bookings WHERE patient_id = $1) AS total_bookings,
         (SELECT count(*)::int FROM bookings WHERE patient_id = $1 AND status = 'pending_review') AS pending_requests,
         (SELECT count(*)::int FROM bookings
           WHERE patient_id = $1 AND collection_date >= $2::date
             AND status IN ('approved','collector_assigned','sample_collected','received_at_lab','processing')) AS upcoming_appointments,
         (SELECT count(*)::int FROM reports WHERE patient_id = $1 AND status = 'published') AS reports_available,
         (SELECT count(*)::int FROM notifications WHERE user_id = $1 AND is_read = false) AS unread_notifications`,
      [patientId, today],
    ),
    q.query<Row>(
      `SELECT r.id, r.published_at, b.reference, b.collection_date::text AS collection_date,
              (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
       FROM reports r JOIN bookings b ON b.id = r.booking_id
       WHERE r.patient_id = $1 AND r.status = 'published'
       ORDER BY r.published_at DESC LIMIT 1`,
      [patientId],
    ),
    q.query<Row>(
      `SELECT id, reference, status, to_char(collection_date, 'YYYY-MM-DD') AS collection_date,
              window_label, created_at, updated_at
       FROM bookings WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [patientId],
    ),
    q.query<Row>(
      `SELECT id, reference, status, to_char(collection_date, 'YYYY-MM-DD') AS collection_date,
              window_label, updated_at
       FROM bookings
       WHERE patient_id = $1
         AND status NOT IN ('completed','rejected','cancelled')
       ORDER BY
         CASE WHEN collection_date >= $2::date THEN 0 ELSE 1 END,
         collection_date ASC
       LIMIT 1`,
      [patientId, today],
    ),
  ]);
  return {
    ...rows[0],
    latest_report: latestReport[0] ?? null,
    latest_booking: latestBooking[0] ?? null,
    active_booking: activeBooking[0] ?? null,
  };
}

export async function patientPublishedResults(q: Queryable, patientId: string): Promise<Row[]> {
  return q.query<Row>(
    `SELECT i.id, i.parameter_name, i.test_name, i.value_numeric::float8 AS value_numeric,
            i.value_text, i.unit, i.reference_min::float8 AS reference_min,
            i.reference_max::float8 AS reference_max, i.reference_text, i.flag, i.comment,
            to_char(b.collection_date, 'YYYY-MM-DD') AS result_date,
            r.id AS report_id, r.published_at, b.reference AS booking_reference
     FROM report_result_items i
     JOIN reports r ON r.id = i.report_id
     JOIN bookings b ON b.id = r.booking_id
     WHERE r.patient_id = $1 AND r.status = 'published'
     ORDER BY b.collection_date ASC, i.sort_order ASC`,
    [patientId],
  );
}

export async function adminOverview(q: Queryable): Promise<Row> {
  const today = todayInAppTz();
  // Every panel is independent. Running them in parallel keeps the dashboard
  // fast even when the database is a remote pooled connection.
  const [rows, todayList, pendingList, recentBookings, recentPatients, recentReports] =
    await Promise.all([
      q.query<Row>(
        `SELECT
           (SELECT count(*)::int FROM profiles WHERE role = 'patient') AS total_patients,
           (SELECT count(*)::int FROM lab_tests) AS total_tests,
           (SELECT count(*)::int FROM lab_tests WHERE is_active = true) AS active_tests,
           (SELECT count(*)::int FROM bookings) AS total_bookings,
           (SELECT count(*)::int FROM bookings WHERE status = 'pending_review') AS pending_bookings,
           (SELECT count(*)::int FROM bookings WHERE status IN ('approved','collector_assigned')) AS approved_appointments,
           (SELECT count(*)::int FROM bookings WHERE status IN
             ('approved','collector_assigned','sample_collected','received_at_lab','processing','report_ready')) AS confirmed_bookings,
           (SELECT count(*)::int FROM bookings WHERE status = 'completed') AS completed_bookings,
           (SELECT count(*)::int FROM bookings WHERE status = 'cancelled') AS cancelled_bookings,
           (SELECT count(*)::int FROM bookings WHERE status = 'rejected') AS rejected_bookings,
           (SELECT count(*)::int FROM bookings WHERE collection_date = $1::date
             AND status NOT IN ('rejected','cancelled')) AS todays_collections,
           (SELECT count(*)::int FROM bookings WHERE status IN
             ('sample_collected','received_at_lab','processing','report_ready','completed')) AS samples_collected,
           (SELECT count(*)::int FROM bookings WHERE status = 'processing') AS tests_processing,
           (SELECT count(*)::int FROM reports r
             WHERE r.status NOT IN ('published','superseded')) AS reports_awaiting_publication,
           (SELECT count(*)::int FROM reports r
             WHERE r.status NOT IN ('published','superseded')) AS pending_reports,
           (SELECT count(*)::int FROM bookings b
             WHERE b.status IN ('processing','report_ready')
               AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.booking_id = b.id
                 AND r.status IN ('published'))) AS reports_awaiting_upload,
           (SELECT count(*)::int FROM reports WHERE status = 'published') AS published_reports,
           (SELECT count(*)::int FROM reports) AS total_reports,
           (SELECT count(*)::int FROM payments WHERE status = 'pending_verification')
             AS payments_awaiting_verification`,
        [today],
      ),
      q.query<Row>(
        `SELECT b.id, b.reference, b.status, b.patient_name, b.window_label,
                to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date, b.assigned_collector,
                (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
         FROM bookings b
         WHERE b.collection_date = $1::date AND b.status NOT IN ('rejected','cancelled')
         ORDER BY b.window_start NULLS LAST
         LIMIT 12`,
        [today],
      ),
      q.query<Row>(
        `SELECT b.id, b.reference, b.status, b.patient_name, b.city,
                to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date, b.window_label, b.created_at,
                (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
         FROM bookings b WHERE b.status = 'pending_review'
         ORDER BY b.created_at ASC LIMIT 6`,
      ),
      q.query<Row>(
        `SELECT b.id, b.reference, b.status, b.patient_name, b.city,
                to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date, b.window_label, b.created_at,
                (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
         FROM bookings b
         ORDER BY b.created_at DESC LIMIT 6`,
      ),
      q.query<Row>(
        `SELECT p.id, p.full_name, p.email, p.created_at, d.city
         FROM profiles p LEFT JOIN patient_details d ON d.patient_id = p.id
         WHERE p.role = 'patient'
         ORDER BY p.created_at DESC LIMIT 5`,
      ),
      q.query<Row>(
        `SELECT r.id, r.version, r.status, r.file_name, r.published_at, r.created_at,
                p.full_name AS patient_name, b.reference AS booking_reference
         FROM reports r
         JOIN bookings b ON b.id = r.booking_id
         JOIN profiles p ON p.id = r.patient_id
         ORDER BY r.created_at DESC LIMIT 6`,
      ),
    ]);
  return {
    ...rows[0],
    todays_schedule: todayList,
    pending_queue: pendingList,
    recent_bookings: recentBookings,
    recent_patients: recentPatients,
    recent_reports: recentReports,
  };
}

export async function adminCharts(q: Queryable): Promise<{
  bookingsByDay: Row[];
  bookingsByStatus: Row[];
  popularCategories: Row[];
  publicationsByWeek: Row[];
}> {
  const today = todayInAppTz();
  const [bookingsByDay, bookingsByStatus, popularCategories, publicationsByWeek] = await Promise.all([
    q.query<Row>(
      `SELECT to_char(day, 'YYYY-MM-DD') AS date, count(b.id)::int AS bookings
       FROM generate_series($1::date - interval '13 days', $1::date, interval '1 day') AS day
       LEFT JOIN bookings b ON b.created_at::date = day::date
       GROUP BY day ORDER BY day`,
      [today],
    ),
    q.query<Row>(
      `SELECT status, count(*)::int AS count FROM bookings GROUP BY status ORDER BY count DESC`,
    ),
    q.query<Row>(
      `SELECT c.name AS category, count(bt.id)::int AS count
       FROM booking_tests bt
       JOIN lab_tests t ON t.id = bt.test_id
       JOIN test_categories c ON c.id = t.category_id
       GROUP BY c.name ORDER BY count DESC LIMIT 6`,
    ),
    q.query<Row>(
      `SELECT to_char(date_trunc('week', published_at), 'YYYY-MM-DD') AS week, count(*)::int AS count
       FROM reports WHERE status = 'published' AND published_at IS NOT NULL
       GROUP BY date_trunc('week', published_at)
       ORDER BY date_trunc('week', published_at) DESC LIMIT 8`,
    ),
  ]);
  return { bookingsByDay, bookingsByStatus, popularCategories, publicationsByWeek: publicationsByWeek.reverse() };
}

export async function adminTestOptions(q: Queryable): Promise<Row[]> {
  return q.query<Row>(
    `SELECT c.id, c.name, count(t.id)::int AS test_count
     FROM test_categories c LEFT JOIN lab_tests t ON t.category_id = c.id AND t.is_active = true
     GROUP BY c.id ORDER BY c.sort_order`,
  );
}

export async function reportStatusCounts(q: Queryable): Promise<Row[]> {
  return q.query<Row>(
    'SELECT status, count(*)::int AS count FROM reports GROUP BY status ORDER BY count DESC',
  );
}
