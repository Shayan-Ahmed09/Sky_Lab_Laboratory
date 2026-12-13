# SkyLab Database ERD

The schema is defined in [`server/src/db/schema.ts`](../server/src/db/schema.ts). The same SQL is applied to Supabase Postgres and to the embedded PGlite database used for local development. Supabase-only RLS and storage policies live in [`server/src/db/policies.ts`](../server/src/db/policies.ts).

```mermaid
erDiagram
    PROFILES ||--o| PATIENT_DETAILS : "has collection details"
    PROFILES ||--o{ BOOKINGS : "requests"
    PROFILES ||--o{ REPORTS : "owns"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ AUDIT_LOGS : "acts (actor)"
    PROFILES ||--o{ LAB_TESTS : "creates"

    TEST_CATEGORIES ||--o{ LAB_TESTS : "groups"

    COLLECTION_SLOTS ||--o{ BOOKINGS : "scheduled in"

    BOOKINGS ||--o{ BOOKING_TESTS : "contains"
    LAB_TESTS ||--o{ BOOKING_TESTS : "snapshot of"

    BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : "timeline"
    BOOKINGS ||--o{ REPORTS : "has versions"

    REPORTS ||--o{ REPORT_RESULT_ITEMS : "structured values"

    PROFILES ||--o{ PAYMENTS : "pays"
    BOOKINGS ||--o{ PAYMENTS : "billed by"
    PAYMENTS ||--o{ PAYMENT_EVENTS : "history"
    PAYMENTS ||--o{ PAYMENT_GATEWAY_EVENTS : "provider events"

    PROFILES {
        uuid id PK
        text full_name
        text email UK
        text role "patient | admin"
        text avatar_url
        boolean is_active
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
    }

    PATIENT_DETAILS {
        uuid id PK
        uuid patient_id FK,UK
        text phone
        date date_of_birth
        text address_line
        text city
        text emergency_contact
        timestamptz created_at
        timestamptz updated_at
    }

    TEST_CATEGORIES {
        uuid id PK
        text name UK
        text slug UK
        text description
        boolean is_active
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
    }

    LAB_TESTS {
        uuid id PK
        text test_code UK
        text name
        uuid category_id FK
        text description
        text purpose
        text sample_type
        text preparation_instructions
        boolean fasting_required
        numeric fasting_hours
        integer turnaround_hours
        numeric price
        text disclaimer
        boolean is_active
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    COLLECTION_SLOTS {
        uuid id PK
        date slot_date
        time start_time
        time end_time
        text label
        integer capacity "1..200"
        boolean is_enabled
        timestamptz created_at
        timestamptz updated_at
    }

    BOOKINGS {
        uuid id PK
        text reference UK
        uuid patient_id FK
        uuid slot_id FK
        date collection_date
        text window_label
        time window_start
        time window_end
        text patient_name
        text contact_phone
        text address_line
        text city
        date date_of_birth
        text emergency_contact
        text notes
        text status "workflow status"
        text assigned_collector
        text admin_notes
        text rejection_reason
        text cancellation_reason
        uuid cancelled_by FK
        timestamptz approved_at
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }

    BOOKING_TESTS {
        uuid id PK
        uuid booking_id FK
        uuid test_id FK
        text test_code
        text test_name
        text category_name
        text sample_type
        boolean fasting_required
        numeric fasting_hours
        text preparation_instructions
        numeric price
    }

    BOOKING_STATUS_HISTORY {
        uuid id PK
        uuid booking_id FK
        text from_status
        text to_status
        uuid actor_id FK
        text actor_role
        text note
        timestamptz created_at
    }

    REPORTS {
        uuid id PK
        uuid booking_id FK
        uuid patient_id FK
        integer version
        text status "report status"
        text storage_path "private"
        text file_name
        text file_type
        integer file_size
        jsonb ai_draft
        jsonb ai_approved
        text ai_provider
        text ai_model
        timestamptz ai_generated_at
        uuid uploaded_by FK
        uuid reviewed_by FK
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }

    REPORT_RESULT_ITEMS {
        uuid id PK
        uuid report_id FK
        text parameter_name
        text test_name
        numeric value_numeric
        text value_text
        text unit
        numeric reference_min
        numeric reference_max
        text reference_text
        text flag "low | normal | high | unknown"
        text comment
        integer sort_order
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        text type
        text title
        text message
        text entity_type
        uuid entity_id
        boolean is_read
        timestamptz created_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        text actor_email
        text actor_role
        text action
        text entity_type
        text entity_id
        jsonb metadata
        timestamptz created_at
    }

    PAYMENTS {
        uuid id PK
        uuid booking_id FK
        uuid patient_id FK
        text payment_reference UK
        text provider_transaction_id
        text method "easypaisa"
        numeric amount
        text currency "PKR"
        text status
        text payment_mode "manual | gateway"
        text receipt_storage_path
        text receipt_file_name
        text receipt_file_type
        integer receipt_file_size
        text submitted_transaction_reference
        timestamptz submitted_at
        timestamptz verified_at
        uuid verified_by FK
        text rejection_reason
        text failure_reason
        text gateway_checkout_url
        text gateway_reference
        text refund_reason
        timestamptz refund_requested_at
        text refund_confirmed_reference
        timestamptz refunded_at
        timestamptz created_at
        timestamptz updated_at
    }

    PAYMENT_EVENTS {
        uuid id PK
        uuid payment_id FK
        text event
        text from_status
        text to_status
        uuid actor_id FK
        text actor_role
        text note
        jsonb metadata
        timestamptz created_at
    }

    PAYMENT_GATEWAY_EVENTS {
        uuid id PK
        uuid payment_id FK
        text provider_event_id UK
        text event_type
        text payload_hash
        timestamptz created_at
    }

    APP_SETTINGS {
        text key PK
        jsonb value
        timestamptz updated_at
    }
```

---

## Table notes

### `profiles`
Identity mirror for Supabase `auth.users` and the local dev-login. `id` is the Supabase user id. Role is constrained to `patient` / `admin`; `is_active` enables deactivation without deleting clinical history. A case-insensitive partial unique index prevents duplicate emails.

### `patient_details`
One row per patient (`patient_id` is unique). Holds reusable collection defaults: phone, date of birth, address, city, emergency contact. Booking details are still snapshotted on each booking.

### `test_categories`, `lab_tests`
Catalogue. `lab_tests.test_code` is unique. Prices and fasting hours are nullable; turnaround is stored in hours. `is_active` hides tests from public listing without deleting historical booking data.

### `collection_slots`
Concrete bookable windows. `(slot_date, start_time, end_time)` is unique, capacity is 1–200, and `end_time > start_time` is enforced. Actual occupancy is **derived** from non-cancelled/non-rejected bookings; no denormalised counter can drift.

### `bookings`
- `reference` is a human-readable unique booking reference (e.g. `SKL-261211-WCV6`).
- `status` is constrained to the workflow set.
- `slot_id` references the window; date/time/label are also snapshotted so later slot edits do not rewrite history.
- Patient details are snapshotted (`patient_name`, `contact_phone`, `address_line`, `city`, `date_of_birth`, `emergency_contact`) for the collection visit.
- `assigned_collector` stores the collector name (external courier integration is out of scope).
- `rejection_reason` and `cancellation_reason` preserve the audit reason.

### `booking_tests`
Immutable snapshot of what was ordered: code, name, category, sample type, preparation text and price at booking time. `(booking_id, test_id)` is unique, preventing duplicate tests in one booking.

### `booking_status_history`
Append-only timeline. Records `from_status`, `to_status`, actor id and actor role, optional note, and timestamp. Displayed to patients and administrators.

### `reports`
- One row per **version** of a report for a booking. `(booking_id, version)` is unique.
- `storage_path` is the private object key. It is stripped from every patient response.
- `ai_draft` / `ai_approved` store the validated JSON explanation. `ai_approved` is the patient-visible copy.
- `ai_provider` / `ai_model` / `ai_generated_at` record provenance.
- A partial unique index `reports_one_published_per_booking` guarantees at most one `published` row per booking.
- `status` covers the review/publication lifecycle. Published rows are treated as immutable by the service layer.

### `report_result_items`
Structured values entered by administrators. Numeric or text value required at the validation layer. `flag` is computed server-side from the numeric value against `reference_min` / `reference_max` (`low` / `normal` / `high` / `unknown`). Sorting is preserved by `sort_order`.

### `payments`
One row per payment attempt for a booking. Key rules:

- `payment_reference` is a human-readable unique reference (e.g. `PAY-261211-8F3K`).
- `amount` is the server-calculated snapshot: `SUM(booking_tests.price)` + configured home collection fee. It is never supplied by the client.
- `status` is constrained to `unpaid` / `initiated` / `pending_verification` / `paid` / `failed` / `rejected` / `refund_pending` / `refunded` and is separate from booking/report status.
- `payment_mode` is `manual` or `gateway`.
- `receipt_storage_path` is a private object key and is stripped from patient responses. `receipt_available` is exposed instead.
- `submitted_transaction_reference` is the manual evidence reference; `provider_transaction_id` is set on verification or provider confirmation.
- Refund fields (`refund_reason`, `refund_requested_at`, `refund_confirmed_reference`, `refunded_at`) support the documented refund-pending → refunded workflow.
- `payments_one_paid_per_booking` guarantees at most one paid row per booking; `payments_provider_tx_unique` and `payments_submitted_tx_unique` prevent reusing a transaction reference.

### `payment_events`
Append-only payment timeline (`event`, `from_status`, `to_status`, actor, note, metadata). Mirrors booking history and powers the patient/admin history views and audit.

### `payment_gateway_events`
Idempotency ledger for provider callbacks. `provider_event_id` is unique, so a duplicate webhook is ignored. Stores the event type and a payload hash, not raw credentials.

### `notifications`
Per-user in-app notifications. `entity_type` / `entity_id` allow deep links (booking or report). `is_read` powers the unread badge.

### `audit_logs`
Append-only operational record. `actor_email` and `actor_role` are denormalised so deleted/changed profiles do not erase who did what. `metadata` is JSONB for context (IDs, previous/new status, collector name). Never contains report bytes or clinical values. No update/delete path exists in the application.

### `app_settings`
Single-row JSON settings under the key `general`: default collection windows, closed weekdays, booking horizon, patient cancellation toggle, support contact, payment mode/required flag, home collection fee and Easypaisa receiving number/account title. Changes are validated server-side and audited; gateway mode is refused unless the server has real credentials.

---

## Important constraints and indexes

| Object | Purpose |
| --- | --- |
| `profiles_email_unique` | Case-insensitive unique email, partial where email is not null |
| `collection_slots_unique_window` | Prevent duplicate windows for the same date/time |
| `booking_tests_unique` | Prevent duplicate tests in a booking |
| `reports_booking_version_unique` | Monotonic version numbers per booking |
| `reports_one_published_per_booking` | At most one live report per booking |
| `bookings_patient_idx`, `bookings_status_idx`, `bookings_date_idx` | Patient history, queues and daily schedule |
| `reports_patient_idx`, `reports_status_idx` | Patient report list and admin pipeline |
| `result_items_report_idx` | Ordered result reads |
| `notifications_user_idx`, `notifications_unread_idx` | Bell badge and notification list |
| `audit_logs_created_idx`, `audit_logs_entity_idx` | Audit browsing and entity traceability |
| `payments_booking_idx`, `payments_patient_idx`, `payments_status_idx`, `payments_created_idx` | Payment detail, patient list, verification queue and finance metrics |
| `payments_one_paid_per_booking` | At most one paid payment per booking |
| `payments_provider_tx_unique`, `payments_submitted_tx_unique` | A transaction reference cannot settle/repeat across payments |
| `payment_events_payment_idx`, `payment_gateway_events_payment_idx` | Ordered payment history and callback ledger |

---

## Data lifecycle

1. **Booking** — insert `bookings` + `booking_tests` + first `booking_status_history` row in one transaction after locking and counting the slot.
2. **Workflow** — each status change appends history, updates the booking, creates a notification (where relevant) and writes an audit record in one transaction.
3. **Report upload** — validate extension/MIME/magic bytes → store privately → insert `reports` version → audit. A second draft for the same booking is rejected.
4. **Results** — replace the report's `report_result_items` atomically and compute flags. Published reports cannot be edited.
5. **AI** — structured values only → provider → Zod validation → `ai_draft`, status `ai_review_pending`.
6. **Approval** — administrator edits/approves → `ai_approved`, status `awaiting_admin_publication`.
7. **Publication** — within a transaction: mark previous published report `superseded`, set the new one `published`, set the booking to `report_ready`, append history, notify the patient, audit.
8. **Correction** — upload a new version; never mutate a published one.
9. **Payment** — server computes the total from price snapshots + fee → insert/attach a payment for the booking (idempotent) → patient submits evidence privately → `pending_verification`.
10. **Verification** — admin verify (paid) or reject (with reason); gateway payments are settled only by a signed callback. Each action appends `payment_events` + `audit_logs` and notifies the patient.
11. **Refund** — closing a paid booking sets `refund_pending`; `refunded` is written only with a real confirmation reference.

---

## Supabase RLS summary

Full policies are in [`server/src/db/policies.ts`](../server/src/db/policies.ts). At a high level:

- `profiles`: users read/update their own row; admins read all. Role changes are not exposed to clients.
- `patient_details`: owner-only.
- `lab_tests`, `test_categories`: public read for active rows; admin write.
- `collection_slots`: public read for enabled rows; admin write.
- `bookings`, `booking_tests`, `booking_status_history`: owners read their own; admins read/write all. Patients cannot insert directly — bookings are created by the API.
- `reports`, `report_result_items`: patients may read only their own `published` reports and results; admins manage all. `storage_path` is never returned to patients by the API.
- `notifications`: owner-only.
- `audit_logs`: admin read only; inserts happen server-side.
- `app_settings`: public read; admin write.
- `payments`, `payment_events`: patients may read their own rows; admins read all. All writes happen server-side after the service checks.
- `payment_gateway_events`: server/provider only; no patient access.
- Storage: the `medical-reports` and `payment-receipts` buckets are private. Object access is granted through short-lived signed URLs created by the server after an ownership/role check. No public read policy exists.

RLS is **defence in depth**. Every route also enforces authentication, role and ownership in the API.
