export type Role = 'patient' | 'admin';

export interface User {
  id: string;
  email: string | null;
  fullName: string;
  role: Role;
  avatarUrl?: string | null;
  isActive?: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  role: Role;
  avatar_url: string | null;
  is_active: boolean;
  created_at?: string;
  phone: string | null;
  date_of_birth: string | null;
  address_line: string | null;
  city: string | null;
  emergency_contact: string | null;
}

export interface AppConfig {
  appName: string;
  timezone: string;
  authMode: 'dev' | 'supabase';
  storageMode: 'local' | 'supabase';
  demoMode: boolean;
  maxUploadMb: number;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  authProviders?: { google: boolean };
  payment?: { gatewayConfigured: boolean; currency: string };
}

export interface TestCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  test_count: number;
}

export interface LabTest {
  id: string;
  test_code: string;
  name: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  description: string;
  purpose: string | null;
  sample_type: string;
  preparation_instructions: string | null;
  fasting_required: boolean;
  fasting_hours: number | null;
  turnaround_hours: number;
  price: number | null;
  disclaimer: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Slot {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  label: string;
  capacity: number;
  booked: number;
  available: number;
  is_enabled: boolean;
}

export interface AvailabilityDay {
  date: string;
  isClosed: boolean;
  slots: Slot[];
}

export type BookingStatus =
  | 'pending_review'
  | 'approved'
  | 'collector_assigned'
  | 'sample_collected'
  | 'received_at_lab'
  | 'processing'
  | 'report_ready'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export interface BookingTest {
  id?: string;
  test_id: string;
  test_code: string;
  test_name: string;
  category_name: string;
  sample_type: string;
  fasting_required: boolean;
  fasting_hours: number | null;
  preparation_instructions: string | null;
  price: number | null;
}

export interface StatusHistory {
  id: string;
  from_status: string | null;
  to_status: string;
  actor_role: string | null;
  note: string | null;
  created_at: string;
  actor_name?: string | null;
}

export interface ReportSummary {
  id: string;
  version: number;
  status: string;
  file_name: string;
  file_type: string;
  file_size?: number;
  published_at: string | null;
  created_at?: string;
  booking_id: string;
  booking_reference: string;
  collection_date?: string;
  result_count?: number;
  test_names?: string[];
  categories?: string[];
  booking_status?: string;
  patient_name?: string;
  patient_email?: string;
}

export interface Booking {
  id: string;
  reference: string;
  patient_id: string;
  slot_id: string | null;
  status: BookingStatus;
  collection_date: string;
  window_label: string;
  window_start: string | null;
  window_end: string | null;
  patient_name: string;
  contact_phone: string;
  address_line: string;
  city: string;
  date_of_birth: string | null;
  emergency_contact: string | null;
  notes: string | null;
  assigned_collector: string | null;
  admin_notes?: string | null;
  rejection_reason: string | null;
  cancellation_reason: string | null;
  approved_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  patient_email?: string | null;
  patient_profile_phone?: string | null;
  patient_profile_name?: string | null;
  slot_label?: string | null;
  slot_capacity?: number | null;
  subtotal?: number;
  home_collection_fee?: number;
  total?: number;
  payment?: Payment | null;
  tests: BookingTest[];
  history?: StatusHistory[];
  reports?: ReportSummary[];
}

export type PaymentStatus =
  | 'unpaid'
  | 'initiated'
  | 'pending_verification'
  | 'paid'
  | 'failed'
  | 'rejected'
  | 'refund_pending'
  | 'refunded';

export type PaymentMode = 'manual' | 'gateway';

export interface PaymentEvent {
  id: string;
  event: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  metadata: Record<string, unknown>;
  actor_role: string | null;
  actor_name?: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  booking_id: string;
  patient_id: string;
  payment_reference: string;
  provider_transaction_id: string | null;
  method: 'easypaisa';
  amount: number;
  currency: 'PKR' | string;
  status: PaymentStatus;
  payment_mode: PaymentMode;
  receipt_file_name: string | null;
  receipt_file_type: string | null;
  receipt_file_size: number | null;
  receipt_available: boolean;
  submitted_transaction_reference: string | null;
  submitted_at: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  failure_reason: string | null;
  gateway_checkout_url: string | null;
  gateway_reference: string | null;
  refund_reason: string | null;
  refund_requested_at: string | null;
  refund_confirmed_reference: string | null;
  refunded_at: string | null;
  created_at: string;
  updated_at: string;
  booking_reference?: string;
  booking_status?: BookingStatus;
  collection_date?: string;
  window_label?: string;
  patient_name?: string;
  contact_phone?: string;
  address_line?: string;
  city?: string;
  assigned_collector?: string | null;
  patient_email?: string | null;
  patient_profile_name?: string | null;
  verified_by_name?: string | null;
  verified_by_email?: string | null;
  tests?: BookingTest[];
  events?: PaymentEvent[];
}

export type PaymentDetail = Payment & {
  tests: BookingTest[];
  events: PaymentEvent[];
};

export interface PaymentConfig {
  mode: PaymentMode;
  selectedMode: PaymentMode;
  gatewayConfigured: boolean;
  fallbackToManual: boolean;
  method: 'easypaisa';
  receivingNumber: string;
  accountTitle: string;
  currency: string;
  homeCollectionFee: number;
  paymentRequired: boolean;
  maxReceiptMb: number;
}

export interface PaymentMetrics {
  total_records: number;
  verified_payments: number;
  awaiting_verification: number;
  failed_payments: number;
  refunds_pending: number;
  total_collected: number;
  refund_volume: number;
  status_counts: Array<{ status: PaymentStatus; count: number }>;
  activity: Array<{ date: string; count: number; collected: number }>;
}

export interface ReportResult {
  id: string;
  parameter_name: string;
  test_name: string | null;
  value_numeric: number | null;
  value_text: string | null;
  unit: string | null;
  reference_min: number | null;
  reference_max: number | null;
  reference_text: string | null;
  flag: 'low' | 'normal' | 'high' | 'unknown';
  comment: string | null;
  sort_order: number;
}

export interface ReportDetail extends ReportSummary {
  status: string;
  storage_path?: string;
  results: ReportResult[];
  window_label?: string;
  file_size: number;
  updated_at?: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ResultPoint {
  date: string;
  value: number;
  referenceMin: number | null;
  referenceMax: number | null;
  referenceText: string | null;
  flag: string;
  reportId: string;
  reportDate: string | null;
}

export interface ResultSeries {
  key: string;
  parameter: string;
  unit: string | null;
  testName: string | null;
  points: ResultPoint[];
  referenceMin: number | null;
  referenceMax: number | null;
  referenceText: string | null;
  latestFlag: string;
  latestValue: number;
  latestDate: string;
}

export interface PatientCounts {
  total_bookings: number;
  pending_requests: number;
  upcoming_appointments: number;
  reports_available: number;
  unread_notifications: number;
  latest_report: {
    id: string;
    published_at: string;
    reference: string;
    collection_date: string;
    test_names: string | null;
  } | null;
  latest_booking: {
    id: string;
    reference: string;
    status: BookingStatus;
    collection_date: string;
    window_label: string;
    created_at: string;
    updated_at: string;
  } | null;
  active_booking: {
    id: string;
    reference: string;
    status: BookingStatus;
    collection_date: string;
    window_label: string;
    updated_at: string;
  } | null;
}

export interface PatientAnalytics {
  counts: PatientCounts;
  series: ResultSeries[];
  recent_results: Array<{
    id: string;
    parameter: string;
    test_name: string | null;
    value: number | string | null;
    unit: string | null;
    reference_text: string | null;
    flag: string;
    date: string;
    report_id: string;
  }>;
  disclaimer: string;
}

export interface AdminOverview {
  total_patients: number;
  total_tests: number;
  active_tests: number;
  total_bookings: number;
  pending_bookings: number;
  approved_appointments: number;
  confirmed_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  rejected_bookings: number;
  todays_collections: number;
  samples_collected: number;
  tests_processing: number;
  reports_awaiting_publication: number;
  pending_reports: number;
  reports_awaiting_upload: number;
  published_reports: number;
  total_reports: number;
  payments_awaiting_verification: number;
  todays_schedule: Array<{
    id: string;
    reference: string;
    status: BookingStatus;
    patient_name: string;
    window_label: string;
    collection_date: string;
    assigned_collector: string | null;
    test_names: string | null;
  }>;
  pending_queue: Array<{
    id: string;
    reference: string;
    status: BookingStatus;
    patient_name: string;
    city: string;
    collection_date: string;
    window_label: string;
    created_at: string;
    test_names: string | null;
  }>;
  recent_bookings: Array<{
    id: string;
    reference: string;
    status: BookingStatus;
    patient_name: string;
    city: string;
    collection_date: string;
    window_label: string;
    created_at: string;
    test_names: string | null;
  }>;
  recent_patients: Array<{
    id: string;
    full_name: string;
    email: string | null;
    city: string | null;
    created_at: string;
  }>;
  recent_reports: Array<{
    id: string;
    version: number;
    status: string;
    file_name: string;
    published_at: string | null;
    created_at: string;
    patient_name: string;
    booking_reference: string;
  }>;
}

export interface AdminAnalytics {
  overview: AdminOverview;
  charts: {
    bookingsByDay: Array<{ date: string; bookings: number }>;
    bookingsByStatus: Array<{ status: BookingStatus; count: number }>;
    popularCategories: Array<{ category: string; count: number }>;
    publicationsByWeek: Array<{ week: string; count: number }>;
  };
  test_options: Array<{ id: string; name: string; test_count: number }>;
  report_status: Array<{ status: string; count: number }>;
}

export interface AppSettings {
  slotWindows: Array<{ key: string; label: string; start: string; end: string; capacity: number }>;
  closedWeekdays: number[];
  bookingHorizonDays: number;
  allowPatientCancellation: boolean;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  paymentMode: PaymentMode;
  paymentRequired: boolean;
  homeCollectionFee: number;
  easypaisaReceivingNumber: string;
  easypaisaAccountTitle: string;
}

export interface AdminPatient {
  id: string;
  full_name: string;
  email: string | null;
  created_at: string;
  is_active: boolean;
  phone: string | null;
  date_of_birth?: string | null;
  address_line?: string | null;
  city: string | null;
  emergency_contact?: string | null;
  bookings_count: number;
  published_reports: number;
  last_booking_at: string | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
