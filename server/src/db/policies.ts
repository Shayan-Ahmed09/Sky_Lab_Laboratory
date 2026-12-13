/**
 * Supabase-only defense-in-depth: Row Level Security + Storage policies.
 * The SkyLab API always authenticates and authorizes requests with its own
 * server-side checks; these policies protect data if the anon key is ever used
 * directly from a client. Applied by `npm run db:migrate` against Supabase, or
 * by the generated Supabase migration.
 */
export const POLICIES_SQL = /* sql */ `
-- The platform API talks to the database with the service role, which bypasses
-- RLS. These policies are an additional layer for any direct client access.
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_result_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_gateway_events ENABLE ROW LEVEL SECURITY;

-- Profiles -----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own ON profiles;
CREATE POLICY profiles_select_own ON profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS profiles_update_own ON profiles;
CREATE POLICY profiles_update_own ON profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url) ON profiles TO authenticated;

-- Patient details ----------------------------------------------------------
DROP POLICY IF EXISTS patient_details_own ON patient_details;
CREATE POLICY patient_details_own ON patient_details FOR SELECT TO authenticated
  USING (patient_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS patient_details_update_own ON patient_details;
CREATE POLICY patient_details_update_own ON patient_details FOR UPDATE TO authenticated
  USING (patient_id = auth.uid()) WITH CHECK (patient_id = auth.uid());
DROP POLICY IF EXISTS patient_details_insert_own ON patient_details;
CREATE POLICY patient_details_insert_own ON patient_details FOR INSERT TO authenticated
  WITH CHECK (patient_id = auth.uid());

-- Catalog ------------------------------------------------------------------
DROP POLICY IF EXISTS catalog_categories_public ON test_categories;
CREATE POLICY catalog_categories_public ON test_categories FOR SELECT TO anon, authenticated
  USING (is_active = true OR is_admin());
DROP POLICY IF EXISTS catalog_tests_public ON lab_tests;
CREATE POLICY catalog_tests_public ON lab_tests FOR SELECT TO anon, authenticated
  USING (is_active = true OR is_admin());

-- Scheduling ---------------------------------------------------------------
DROP POLICY IF EXISTS slots_public_read ON collection_slots;
CREATE POLICY slots_public_read ON collection_slots FOR SELECT TO anon, authenticated
  USING ((is_enabled = true AND slot_date >= current_date) OR is_admin());

-- Bookings -----------------------------------------------------------------
DROP POLICY IF EXISTS bookings_select_own ON bookings;
CREATE POLICY bookings_select_own ON bookings FOR SELECT TO authenticated
  USING (patient_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS booking_tests_select_own ON booking_tests;
CREATE POLICY booking_tests_select_own ON booking_tests FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM bookings b WHERE b.id = booking_tests.booking_id
      AND (b.patient_id = auth.uid() OR is_admin())
  ));
DROP POLICY IF EXISTS booking_history_select_own ON booking_status_history;
CREATE POLICY booking_history_select_own ON booking_status_history FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM bookings b WHERE b.id = booking_status_history.booking_id
      AND (b.patient_id = auth.uid() OR is_admin())
  ));

-- Reports: patients only ever see their own PUBLISHED reports --------------
DROP POLICY IF EXISTS reports_select_own_published ON reports;
CREATE POLICY reports_select_own_published ON reports FOR SELECT TO authenticated
  USING ((patient_id = auth.uid() AND status = 'published') OR is_admin());
DROP POLICY IF EXISTS result_items_select_own_published ON report_result_items;
CREATE POLICY result_items_select_own_published ON report_result_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM reports r WHERE r.id = report_result_items.report_id
      AND ((r.patient_id = auth.uid() AND r.status = 'published') OR is_admin())
  ));

-- Notifications ------------------------------------------------------------
DROP POLICY IF EXISTS notifications_select_own ON notifications;
CREATE POLICY notifications_select_own ON notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS notifications_update_own ON notifications;
CREATE POLICY notifications_update_own ON notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE UPDATE ON notifications FROM authenticated;
GRANT UPDATE (is_read) ON notifications TO authenticated;

-- Operational records ------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_admin_read ON audit_logs;
CREATE POLICY audit_logs_admin_read ON audit_logs FOR SELECT TO authenticated
  USING (is_admin());
DROP POLICY IF EXISTS app_settings_admin_read ON app_settings;
CREATE POLICY app_settings_admin_read ON app_settings FOR SELECT TO authenticated
  USING (is_admin());

-- Payments ------------------------------------------------------------------
-- Patients may read their own payment rows. All writes go through the API
-- with the service role after authorization; clients can never update a status.
DROP POLICY IF EXISTS payments_select_own ON payments;
CREATE POLICY payments_select_own ON payments FOR SELECT TO authenticated
  USING (patient_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS payment_events_select_own ON payment_events;
CREATE POLICY payment_events_select_own ON payment_events FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM payments p WHERE p.id = payment_events.payment_id
      AND (p.patient_id = auth.uid() OR is_admin())
  ));
DROP POLICY IF EXISTS payment_gateway_events_admin_read ON payment_gateway_events;
CREATE POLICY payment_gateway_events_admin_read ON payment_gateway_events FOR SELECT TO authenticated
  USING (is_admin());

-- Grants (Supabase normally provides these by default) ---------------------
GRANT SELECT ON test_categories, lab_tests, collection_slots TO anon;
GRANT SELECT ON profiles, patient_details, test_categories, lab_tests,
  collection_slots, bookings, booking_tests, booking_status_history,
  reports, report_result_items, notifications, audit_logs, app_settings,
  payments, payment_events TO authenticated;

-- Auth integration ---------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_id_fkey') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_id_fkey
      FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    lower(NEW.email),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Private storage bucket ---------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('medical-reports', 'medical-reports', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS medical_reports_read_own ON storage.objects;
CREATE POLICY medical_reports_read_own ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'medical-reports'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Private payment receipts. Direct reads are limited to the owning patient;
-- administrators and the API use service-role signed URLs after authorization.
INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-receipts', 'payment-receipts', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS payment_receipts_read_own ON storage.objects;
CREATE POLICY payment_receipts_read_own ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-receipts'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
`;
