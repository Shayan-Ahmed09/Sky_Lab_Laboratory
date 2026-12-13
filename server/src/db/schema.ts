/**
 * SkyLab relational schema (PostgreSQL).
 *
 * This file is the single source of truth for the application tables.
 * It is portable between Supabase Postgres and the embedded PGlite database
 * used for zero-configuration local development. Supabase-specific RLS and
 * storage policies live in `policies.ts` and are only applied on Supabase.
 */
export const SCHEMA_VERSION = '20260101000000_init';

export const SCHEMA_SQL = /* sql */ `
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
`;

/**
 * Payments are added as a separate, additive migration so an existing SkyLab
 * database is upgraded in place. No existing table is dropped or rewritten.
 */
export const PAYMENT_SCHEMA_VERSION = '20260101000002_payments';

export const PAYMENT_SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  payment_reference text NOT NULL UNIQUE,
  provider_transaction_id text,
  method text NOT NULL DEFAULT 'easypaisa' CHECK (method IN ('easypaisa')),
  amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'PKR' CHECK (currency = 'PKR'),
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN (
    'unpaid', 'initiated', 'pending_verification', 'paid',
    'failed', 'rejected', 'refund_pending', 'refunded'
  )),
  payment_mode text NOT NULL DEFAULT 'manual' CHECK (payment_mode IN ('manual', 'gateway')),
  receipt_storage_path text,
  receipt_file_name text,
  receipt_file_type text,
  receipt_file_size integer,
  submitted_transaction_reference text,
  submitted_at timestamptz,
  verified_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  rejection_reason text,
  failure_reason text,
  gateway_checkout_url text,
  gateway_reference text,
  refund_reason text,
  refund_requested_at timestamptz,
  refund_confirmed_reference text,
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments (booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_patient_idx ON payments (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_status_idx ON payments (status);
CREATE INDEX IF NOT EXISTS payments_created_idx ON payments (created_at DESC);
-- Financial integrity: at most one successful payment per booking, and a
-- provider transaction reference can never settle two payments.
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_paid_per_booking
  ON payments (booking_id) WHERE status = 'paid';
CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_tx_unique
  ON payments (lower(provider_transaction_id)) WHERE provider_transaction_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payments_submitted_tx_unique
  ON payments (lower(submitted_transaction_reference))
  WHERE submitted_transaction_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role text,
  event text NOT NULL,
  from_status text,
  to_status text,
  note text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_events_payment_idx ON payment_events (payment_id, created_at);

-- Idempotency ledger for provider callbacks. A repeated event id is ignored.
CREATE TABLE IF NOT EXISTS payment_gateway_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  provider_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  payload_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_gateway_events_payment_idx
  ON payment_gateway_events (payment_id, created_at DESC);

DROP TRIGGER IF EXISTS payments_updated_at ON payments;
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
`;
