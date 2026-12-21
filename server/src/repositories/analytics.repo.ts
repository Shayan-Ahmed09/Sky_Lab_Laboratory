import type { Queryable, Row } from '../db/adapter';
import { todayInAppTz } from '../lib/time';

export async function patientDashboardCounts(q: Queryable, patientId: string): Promise<Row> {
  const today = todayInAppTz();
  // One statement keeps the dashboard to a single connection/round-trip,
  // which matters on serverless + pooled Postgres connections.
  const rows = await q.query<Row>(
    `SELECT
       (SELECT count(*)::int FROM bookings WHERE patient_id = $1) AS total_bookings,
       (SELECT count(*)::int FROM bookings WHERE patient_id = $1 AND status = 'pending_review') AS pending_requests,
       (SELECT count(*)::int FROM bookings
         WHERE patient_id = $1 AND collection_date >= $2::date
           AND status IN ('approved','collector_assigned','sample_collected','received_at_lab','processing')) AS upcoming_appointments,
       (SELECT count(*)::int FROM reports WHERE patient_id = $1 AND status = 'published') AS reports_available,
       (SELECT count(*)::int FROM notifications WHERE user_id = $1 AND is_read = false) AS unread_notifications,
       (SELECT row_to_json(x) FROM (
          SELECT r.id, r.published_at, b.reference, b.collection_date::text AS collection_date,
                 (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
          FROM reports r JOIN bookings b ON b.id = r.booking_id
          WHERE r.patient_id = $1 AND r.status = 'published'
          ORDER BY r.published_at DESC LIMIT 1
        ) x) AS latest_report,
       (SELECT row_to_json(x) FROM (
          SELECT id, reference, status, to_char(collection_date, 'YYYY-MM-DD') AS collection_date,
                 window_label, created_at, updated_at
          FROM bookings WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 1
        ) x) AS latest_booking,
       (SELECT row_to_json(x) FROM (
          SELECT id, reference, status, to_char(collection_date, 'YYYY-MM-DD') AS collection_date,
                 window_label, updated_at
          FROM bookings
          WHERE patient_id = $1
            AND status NOT IN ('completed','rejected','cancelled')
          ORDER BY
            CASE WHEN collection_date >= $2::date THEN 0 ELSE 1 END,
            collection_date ASC
          LIMIT 1
        ) x) AS active_booking`,
    [patientId, today],
  );
  return rows[0] ?? {};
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

export interface AdminAnalyticsBundle {
  overview: Row;
  charts: {
    bookingsByDay: Row[];
    bookingsByStatus: Row[];
    popularCategories: Row[];
    publicationsByWeek: Row[];
  };
  test_options: Row[];
  report_status: Row[];
}

export async function adminAnalyticsBundle(q: Queryable): Promise<AdminAnalyticsBundle> {
  const today = todayInAppTz();
  // The dashboard needs counts, schedule, queues, recent activity and charts.
  // They are all independent read-only aggregates, so a single SQL statement
  // returns them together in one round-trip and one pooled connection.
  const rows = await q.query<Row>(
    `WITH counts AS (
       SELECT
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
         (SELECT count(*)::int FROM reports
           WHERE status NOT IN ('published','superseded')) AS reports_awaiting_publication,
         (SELECT count(*)::int FROM reports
           WHERE status NOT IN ('published','superseded')) AS pending_reports,
         (SELECT count(*)::int FROM bookings b
           WHERE b.status IN ('processing','report_ready')
             AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.booking_id = b.id
               AND r.status IN ('published'))) AS reports_awaiting_upload,
         (SELECT count(*)::int FROM reports WHERE status = 'published') AS published_reports,
         (SELECT count(*)::int FROM reports) AS total_reports,
         (SELECT count(*)::int FROM payments WHERE status = 'pending_verification')
           AS payments_awaiting_verification
     ),
     today_schedule AS (
       SELECT COALESCE(json_agg(json_build_object(
         'id', s.id, 'reference', s.reference, 'status', s.status,
         'patient_name', s.patient_name, 'window_label', s.window_label,
         'collection_date', to_char(s.collection_date, 'YYYY-MM-DD'),
         'assigned_collector', s.assigned_collector, 'test_names', s.test_names
       ) ORDER BY s.window_start NULLS LAST), '[]'::json) AS data
       FROM (
         SELECT b.id, b.reference, b.status, b.patient_name, b.window_label,
                b.collection_date, b.assigned_collector, b.window_start,
                (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
         FROM bookings b
         WHERE b.collection_date = $1::date AND b.status NOT IN ('rejected','cancelled')
         ORDER BY b.window_start NULLS LAST
         LIMIT 12
       ) s
     ),
     pending_list AS (
       SELECT COALESCE(json_agg(json_build_object(
         'id', s.id, 'reference', s.reference, 'status', s.status,
         'patient_name', s.patient_name, 'city', s.city, 'collection_date', s.collection_date,
         'window_label', s.window_label, 'created_at', s.created_at, 'test_names', s.test_names
       ) ORDER BY s.created_at ASC), '[]'::json) AS data
       FROM (
         SELECT b.id, b.reference, b.status, b.patient_name, b.city, b.window_label, b.created_at,
                to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
                (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
         FROM bookings b WHERE b.status = 'pending_review'
         ORDER BY b.created_at ASC LIMIT 6
       ) s
     ),
     recent_bookings AS (
       SELECT COALESCE(json_agg(json_build_object(
         'id', s.id, 'reference', s.reference, 'status', s.status,
         'patient_name', s.patient_name, 'city', s.city, 'collection_date', s.collection_date,
         'window_label', s.window_label, 'created_at', s.created_at, 'test_names', s.test_names
       ) ORDER BY s.created_at DESC), '[]'::json) AS data
       FROM (
         SELECT b.id, b.reference, b.status, b.patient_name, b.city, b.window_label, b.created_at,
                to_char(b.collection_date, 'YYYY-MM-DD') AS collection_date,
                (SELECT string_agg(bt.test_name, ', ') FROM booking_tests bt WHERE bt.booking_id = b.id) AS test_names
         FROM bookings b
         ORDER BY b.created_at DESC LIMIT 6
       ) s
     ),
     recent_patients AS (
       SELECT COALESCE(json_agg(json_build_object(
         'id', s.id, 'full_name', s.full_name, 'email', s.email,
         'created_at', s.created_at, 'city', s.city
       ) ORDER BY s.created_at DESC), '[]'::json) AS data
       FROM (
         SELECT p.id, p.full_name, p.email, p.created_at, d.city
         FROM profiles p LEFT JOIN patient_details d ON d.patient_id = p.id
         WHERE p.role = 'patient'
         ORDER BY p.created_at DESC LIMIT 5
       ) s
     ),
     recent_reports AS (
       SELECT COALESCE(json_agg(json_build_object(
         'id', s.id, 'version', s.version, 'status', s.status, 'file_name', s.file_name,
         'published_at', s.published_at, 'created_at', s.created_at,
         'patient_name', s.patient_name, 'booking_reference', s.booking_reference
       ) ORDER BY s.created_at DESC), '[]'::json) AS data
       FROM (
         SELECT r.id, r.version, r.status, r.file_name, r.published_at, r.created_at,
                p.full_name AS patient_name, b.reference AS booking_reference
         FROM reports r
         JOIN bookings b ON b.id = r.booking_id
         JOIN profiles p ON p.id = r.patient_id
         ORDER BY r.created_at DESC LIMIT 6
       ) s
     ),
     bookings_by_day AS (
       SELECT COALESCE(json_agg(json_build_object(
         'date', to_char(s.day, 'YYYY-MM-DD'), 'bookings', s.bookings
       ) ORDER BY s.day), '[]'::json) AS data
       FROM (
         SELECT day, count(b.id)::int AS bookings
         FROM generate_series($1::date - interval '13 days', $1::date, interval '1 day') AS day
         LEFT JOIN bookings b ON b.created_at::date = day::date
         GROUP BY day ORDER BY day
       ) s
     ),
     bookings_by_status AS (
       SELECT COALESCE(json_agg(json_build_object(
         'status', s.status, 'count', s.count
       ) ORDER BY s.count DESC), '[]'::json) AS data
       FROM (
         SELECT status, count(*)::int AS count FROM bookings GROUP BY status ORDER BY count DESC
       ) s
     ),
     popular_categories AS (
       SELECT COALESCE(json_agg(json_build_object(
         'category', s.category, 'count', s.count
       ) ORDER BY s.count DESC), '[]'::json) AS data
       FROM (
         SELECT c.name AS category, count(bt.id)::int AS count
         FROM booking_tests bt
         JOIN lab_tests t ON t.id = bt.test_id
         JOIN test_categories c ON c.id = t.category_id
         GROUP BY c.name ORDER BY count DESC LIMIT 6
       ) s
     ),
     publications_by_week AS (
       SELECT COALESCE(json_agg(json_build_object(
         'week', s.week, 'count', s.count
       ) ORDER BY s.week_start ASC), '[]'::json) AS data
       FROM (
         SELECT date_trunc('week', published_at) AS week_start,
                to_char(date_trunc('week', published_at), 'YYYY-MM-DD') AS week,
                count(*)::int AS count
         FROM reports WHERE status = 'published' AND published_at IS NOT NULL
         GROUP BY date_trunc('week', published_at)
         ORDER BY date_trunc('week', published_at) DESC LIMIT 8
       ) s
     ),
     test_options AS (
       SELECT COALESCE(json_agg(json_build_object(
         'id', s.id, 'name', s.name, 'test_count', s.test_count
       ) ORDER BY s.sort_order), '[]'::json) AS data
       FROM (
         SELECT c.id, c.name, c.sort_order, count(t.id)::int AS test_count
         FROM test_categories c LEFT JOIN lab_tests t ON t.category_id = c.id AND t.is_active = true
         GROUP BY c.id ORDER BY c.sort_order
       ) s
     ),
     report_status AS (
       SELECT COALESCE(json_agg(json_build_object(
         'status', s.status, 'count', s.count
       ) ORDER BY s.count DESC), '[]'::json) AS data
       FROM (
         SELECT status, count(*)::int AS count FROM reports GROUP BY status ORDER BY count DESC
       ) s
     )
     SELECT
       (SELECT row_to_json(counts) FROM counts) AS overview_counts,
       (SELECT data FROM today_schedule) AS todays_schedule,
       (SELECT data FROM pending_list) AS pending_queue,
       (SELECT data FROM recent_bookings) AS recent_bookings,
       (SELECT data FROM recent_patients) AS recent_patients,
       (SELECT data FROM recent_reports) AS recent_reports,
       (SELECT data FROM bookings_by_day) AS bookings_by_day,
       (SELECT data FROM bookings_by_status) AS bookings_by_status,
       (SELECT data FROM popular_categories) AS popular_categories,
       (SELECT data FROM publications_by_week) AS publications_by_week,
       (SELECT data FROM test_options) AS test_options,
       (SELECT data FROM report_status) AS report_status`,
    [today],
  );
  const row = rows[0] ?? {};
  return {
    overview: {
      ...(row.overview_counts ?? {}),
      todays_schedule: row.todays_schedule ?? [],
      pending_queue: row.pending_queue ?? [],
      recent_bookings: row.recent_bookings ?? [],
      recent_patients: row.recent_patients ?? [],
      recent_reports: row.recent_reports ?? [],
    },
    charts: {
      bookingsByDay: row.bookings_by_day ?? [],
      bookingsByStatus: row.bookings_by_status ?? [],
      popularCategories: row.popular_categories ?? [],
      publicationsByWeek: row.publications_by_week ?? [],
    },
    test_options: row.test_options ?? [],
    report_status: row.report_status ?? [],
  };
}
