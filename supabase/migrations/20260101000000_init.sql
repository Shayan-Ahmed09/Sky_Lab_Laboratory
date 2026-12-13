-- SkyLab database migration (generated from server/src/db/schema.ts and policies.ts)
-- Apply with: supabase db push  OR  npm run db:migrate


CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION is_admin() RETURNS boolean AS $$
DECLARE
  admin boolean;
BEGIN
  SELECT (role = 'admin' AND is_active = true) INTO admin
  FROM profiles WHERE id = auth.uid();
  RETURN COALESCE(admin, false);
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY,
  full_name text NOT NULL DEFAULT '',
  email text,
  role text NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'admin')),
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_unique ON profiles (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS profiles_role_idx ON profiles (role);

CREATE TABLE IF NOT EXISTS patient_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  phone text,
  date_of_birth date,
  address_line text,
  city text,
  emergency_contact text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS test_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lab_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code text NOT NULL UNIQUE,
  name text NOT NULL,
  category_id uuid NOT NULL REFERENCES test_categories(id) ON DELETE RESTRICT,
  description text NOT NULL DEFAULT '',
  purpose text,
  sample_type text NOT NULL DEFAULT 'Blood',
  preparation_instructions text,
  fasting_required boolean NOT NULL DEFAULT false,
  fasting_hours numeric(4, 1) CHECK (fasting_hours IS NULL OR fasting_hours >= 0),
  turnaround_hours integer NOT NULL DEFAULT 24 CHECK (turnaround_hours >= 0),
  price numeric(10, 2) CHECK (price IS NULL OR price >= 0),
  disclaimer text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lab_tests_category_idx ON lab_tests (category_id);
CREATE INDEX IF NOT EXISTS lab_tests_active_idx ON lab_tests (is_active);
CREATE INDEX IF NOT EXISTS lab_tests_name_idx ON lab_tests (lower(name));

-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS collection_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  label text NOT NULL DEFAULT '',
  capacity integer NOT NULL DEFAULT 6 CHECK (capacity > 0 AND capacity <= 200),
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT collection_slots_window_valid CHECK (end_time > start_time),
  CONSTRAINT collection_slots_unique_window UNIQUE (slot_date, start_time, end_time)
);
CREATE INDEX IF NOT EXISTS collection_slots_date_idx ON collection_slots (slot_date);

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  patient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  slot_id uuid REFERENCES collection_slots(id) ON DELETE RESTRICT,
  collection_date date NOT NULL,
  window_label text NOT NULL DEFAULT '',
  window_start time,
  window_end time,
  patient_name text NOT NULL,
  contact_phone text NOT NULL,
  address_line text NOT NULL,
  city text NOT NULL,
  date_of_birth date,
  emergency_contact text,
  notes text,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN (
    'pending_review', 'approved', 'collector_assigned', 'sample_collected',
    'received_at_lab', 'processing', 'report_ready', 'completed',
    'rejected', 'cancelled'
  )),
  assigned_collector text,
  admin_notes text,
  rejection_reason text,
  cancellation_reason text,
  cancelled_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_patient_idx ON bookings (patient_id);
CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings (status);
CREATE INDEX IF NOT EXISTS bookings_date_idx ON bookings (collection_date);
CREATE INDEX IF NOT EXISTS bookings_slot_idx ON bookings (slot_id);
CREATE INDEX IF NOT EXISTS bookings_created_idx ON bookings (created_at DESC);

CREATE TABLE IF NOT EXISTS booking_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES lab_tests(id) ON DELETE RESTRICT,
  test_code text NOT NULL,
  test_name text NOT NULL,
  category_name text NOT NULL,
  sample_type text NOT NULL,
  fasting_required boolean NOT NULL DEFAULT false,
  fasting_hours numeric(4, 1),
  preparation_instructions text,
  price numeric(10, 2),
  CONSTRAINT booking_tests_unique UNIQUE (booking_id, test_id)
);
CREATE INDEX IF NOT EXISTS booking_tests_booking_idx ON booking_tests (booking_id);
CREATE INDEX IF NOT EXISTS booking_tests_test_idx ON booking_tests (test_id);

CREATE TABLE IF NOT EXISTS booking_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  actor_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_history_booking_idx ON booking_status_history (booking_id, created_at);

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL DEFAULT 'uploaded' CHECK (status IN (
    'uploaded', 'processing_review', 'ai_review_pending',
    'awaiting_admin_publication', 'published', 'superseded'
  )),
  storage_path text NOT NULL,
  file_name text NOT NULL,
  file_type text NOT NULL,
  file_size integer NOT NULL,
  ai_draft jsonb,
  ai_approved jsonb,
  ai_provider text,
  ai_model text,
  ai_generated_at timestamptz,
  uploaded_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_booking_version_unique UNIQUE (booking_id, version)
);
CREATE INDEX IF NOT EXISTS reports_patient_idx ON reports (patient_id);
CREATE INDEX IF NOT EXISTS reports_booking_idx ON reports (booking_id);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status);
CREATE UNIQUE INDEX IF NOT EXISTS reports_one_published_per_booking ON reports (booking_id) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS report_result_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  parameter_name text NOT NULL,
  test_name text,
  value_numeric numeric(14, 4),
  value_text text,
  unit text,
  reference_min numeric(14, 4),
  reference_max numeric(14, 4),
  reference_text text,
  flag text NOT NULL DEFAULT 'unknown' CHECK (flag IN ('low', 'normal', 'high', 'unknown')),
  comment text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS result_items_report_idx ON report_result_items (report_id, sort_order);
CREATE INDEX IF NOT EXISTS result_items_parameter_idx ON report_result_items (lower(parameter_name));

-- ---------------------------------------------------------------------------
-- Engagement / operations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (user_id, is_read);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  actor_email text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS patient_details_updated_at ON patient_details;
CREATE TRIGGER patient_details_updated_at BEFORE UPDATE ON patient_details FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS test_categories_updated_at ON test_categories;
CREATE TRIGGER test_categories_updated_at BEFORE UPDATE ON test_categories FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS lab_tests_updated_at ON lab_tests;
CREATE TRIGGER lab_tests_updated_at BEFORE UPDATE ON lab_tests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS collection_slots_updated_at ON collection_slots;
CREATE TRIGGER collection_slots_updated_at BEFORE UPDATE ON collection_slots FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS bookings_updated_at ON bookings;
CREATE TRIGGER bookings_updated_at BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS reports_updated_at ON reports;
CREATE TRIGGER reports_updated_at BEFORE UPDATE ON reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();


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

-- Grants (Supabase normally provides these by default) ---------------------
GRANT SELECT ON test_categories, lab_tests, collection_slots TO anon;
GRANT SELECT ON profiles, patient_details, test_categories, lab_tests,
  collection_slots, bookings, booking_tests, booking_status_history,
  reports, report_result_items, notifications, audit_logs, app_settings TO authenticated;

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

