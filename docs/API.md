# SkyLab API Reference

Base URL: `http://localhost:5000/api` in development (proxied by Vite at `/api`). All responses are JSON.

## Conventions

### Success envelope

```json
{ "data": { "...": "..." } }
```

Created resources use HTTP `201` with the same envelope.

### Error envelope

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "details": [{ "path": "contactPhone", "message": "Enter a valid phone number." }]
  }
}
```

### Authentication

Protected routes require:

```
Authorization: Bearer <supabase-access-token-or-dev-jwt>
```

The server verifies the token, loads the profile, and enforces the role. No client-supplied user id or role is trusted.

### Error codes

| HTTP | Code | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Zod validation failed (`details` lists fields) |
| 400 | `BAD_REQUEST` | Domain input is invalid |
| 401 | `UNAUTHORIZED` | Missing/invalid/expired session |
| 403 | `FORBIDDEN` | Authenticated but not allowed (e.g. patient → admin) |
| 403 | `CORS_DENIED` | Origin not in `CLIENT_ORIGIN` |
| 404 | `NOT_FOUND` | Missing resource, or hidden from this actor |
| 409 | `CONFLICT` | Illegal transition, capacity, duplicate draft, etc. |
| 413 | `PAYLOAD_TOO_LARGE` | Upload exceeds `MAX_UPLOAD_MB` |
| 429 | `RATE_LIMITED` | Rate limit exceeded |
| 500 | `INTERNAL_ERROR` | Unexpected server error (generic message) |
| 503 | `STORAGE_ERROR` | Report storage failed |

---

## System

### `GET /api/health`

Public. Returns app status and active modes.

```json
{
  "data": {
    "status": "ok",
    "app": "SkyLab",
    "time": "2026-12-11T18:00:00.000Z",
    "database": "pglite",
    "auth": "dev",
    "storage": "local"
  }
}
```

### `GET /api/config`

Public, safe configuration for the SPA. Never includes secrets.

```json
{
  "data": {
    "appName": "SkyLab",
    "timezone": "Asia/Karachi",
    "authMode": "dev",
    "storageMode": "local",
    "demoMode": true,
    "maxUploadMb": 10,
    "supabaseUrl": null,
    "supabaseAnonKey": null,
    "authProviders": { "google": false }
  }
}
```

---

## Auth

### `POST /api/auth/dev-login`

Local development only. Disabled in production and when Supabase Auth is configured.

```json
{ "email": "shayan@example.com", "fullName": "Shayan Khan" }
```

Response: `{ token, expiresIn, user, profile }`. New emails are provisioned as `patient`. Emails in `ADMIN_EMAILS` are provisioned/promoted to `admin`. Reuses an existing profile id for the same email so demo history is preserved.

### `GET /api/auth/me`

Auth required. Returns the resolved identity and profile.

```json
{
  "data": {
    "user": { "id": "uuid", "email": "shayan@example.com", "fullName": "Shayan Khan", "role": "patient", "avatarUrl": null },
    "profile": { "id": "uuid", "phone": "+92...", "city": "Karachi", "..." : "..." }
  }
}
```

---

## Profile

### `GET /api/profile`
Auth. Current user + patient details.

### `PATCH /api/profile`
Auth. Body: `{ fullName?, phone?, dateOfBirth?, addressLine?, city?, emergencyContact? }`. Updates `profiles.full_name` and upserts `patient_details`. Returns the updated profile.

### `POST /api/profile/password`
Auth. Body: `{ currentPassword, newPassword }` (new password at least 8 characters, different from the current one). Rate-limited. Verifies the current password with Supabase Auth using the anon key, then updates the password with the service-role client. Returns `{ changed: true }` and records `profile.password_changed` in the audit log. On local dev-mode deployments returns `400` with a clear explanation because no password store is used.

---

## Public catalogue

### `GET /api/tests`
Query: `search?`, `category?` (slug), `sampleType?`. Returns `{ tests: [...] }` with active tests only.

### `GET /api/tests/categories`
Returns `{ categories, sample_types }`.

### `GET /api/tests/:id`
Returns `{ test }` (active only). `404` if missing/inactive.

### `GET /api/availability`
Query: `days` (1–60, default 21), `from?` (`YYYY-MM-DD`).

Returns only enabled, non-full windows from today forward, grouped by date:

```json
{
  "data": {
    "days": [
      {
        "date": "2026-12-12",
        "isClosed": false,
        "slots": [
          {
            "id": "uuid",
            "slot_date": "2026-12-12",
            "start_time": "08:00",
            "end_time": "10:00",
            "label": "Morning",
            "capacity": 6,
            "is_enabled": true,
            "booked": 2,
            "available": 4
          }
        ]
      }
    ],
    "timezone": "Asia/Karachi"
  }
}
```

---

## Patient bookings

All routes require auth. Ownership is enforced server-side; other patients receive `404`.

### `POST /api/bookings`

```json
{
  "testIds": ["uuid"],
  "slotId": "uuid",
  "patientName": "Shayan Khan",
  "contactPhone": "+92 300 1234567",
  "addressLine": "House 24, Street 8, Block C, Gulshan-e-Iqbal",
  "city": "Karachi",
  "dateOfBirth": "1998-04-12",
  "emergencyContact": "+92 300 7654321",
  "notes": "Please call on arrival",
  "preparationAcknowledged": true
}
```

Rules:
- 1–12 unique active tests; all must be bookable.
- Slot must be enabled, not in the past, and have capacity.
- `preparationAcknowledged` must be `true`.
- Status starts at `pending_review`; reference is generated (`SKL-YYMMDD-XXXX`).
- Capacity is checked inside a transaction with the slot row locked (`FOR UPDATE`). Concurrent attempts for the last place return `409`.

Response `201`: `{ booking }` with tests, timeline and history.

### `GET /api/bookings/my`
Query: `search?`, `status?` (comma-separated statuses), `category?`, `page`, `pageSize`.
Returns `{ items, total, page, pageSize }`.

### `GET /api/bookings/:id`
Returns the booking with tests, reports (patient-safe, no storage path) and status history.

### `POST /api/bookings/:id/cancel`
Body: `{ reason? }` (max 300 chars). Allowed only when online cancellation is enabled and no collector has been assigned, and no report is published. Returns `{ booking }`.

---

## Patient reports

Auth + ownership. Only `published` reports are visible.

### `GET /api/reports/my`
Query: `search?`, `category?`, `dateFrom?`, `dateTo?`, `page`, `pageSize`.
Returns `{ items, total, page, pageSize }`.

### `GET /api/reports/:id`
Returns `{ report }` including structured results and flags. `storage_path`, `uploaded_by` and `reviewed_by` are removed.

### `GET /api/reports/:id/download`
Returns `{ url, expiresIn }`. The URL is a 5-minute signed link — Supabase signed URL in production, HMAC-signed `/api/files/:token` locally. Downloading the link does not require the Bearer token, but it expires quickly and is unguessable.

---

## Patient payments (Easypaisa)

Amounts are always calculated on the server from immutable `booking_tests` price snapshots plus the configured home collection fee. The browser cannot supply or override the total. Manual evidence is never auto-approved.

### `GET /api/payments/config`
Auth. Returns the effective payment mode and the instructions patients need:

```json
{
  "mode": "manual",
  "selectedMode": "manual",
  "gatewayConfigured": false,
  "fallbackToManual": false,
  "method": "easypaisa",
  "receivingNumber": "03113496516",
  "accountTitle": "SkyLab Diagnostics",
  "currency": "PKR",
  "homeCollectionFee": 0,
  "paymentRequired": false,
  "maxReceiptMb": 5
}
```

### `GET /api/payments/my`
Auth + ownership. Query: `search?`, `status?` (comma-separated), `page`, `pageSize`. Returns `{ items, total, page, pageSize }` with booking reference/date/patient labels and no storage paths.

### `POST /api/payments/initiate`
Body: `{ bookingId }`. Recomputes the payable total server-side, creates one open payment record per booking (idempotent) and returns `{ payment }`. Rejects zero tests, missing prices and non-positive totals with `400`.

### `GET /api/payments/:id`
Auth + ownership (admins may read any). Returns `{ payment }` with snapshotted tests, events and receipt metadata.

### `POST /api/payments/:id/submit`
`multipart/form-data`: fields `transactionReference` (required), `note` (optional), file `receipt` (optional PDF/PNG/JPEG). Stores the evidence privately, sets `pending_verification` and returns `{ payment }`. Manual mode only; gateway payments cannot accept manual receipts.

### `POST /api/payments/:id/retry`
Reopens a `failed` or `rejected` payment (same record and audit history) and returns `{ payment }`.

### `GET /api/payments/:id/receipt`
Auth + ownership. Returns a short-lived private signed link: `{ url, expiresIn, file_name, file_type }`.

### `POST /api/payments/webhook/easypaisa`
Unauthenticated provider callback. Raw JSON body; signature header `x-easypaisa-signature` or `x-payment-signature` (HMAC-SHA256 hex with `EASYPAISA_WEBHOOK_SECRET`). Payload `{ eventId, paymentReference, status, transactionId?, amount, currency: "PKR", reason? }`. Returns `503` when the gateway is not configured, `401` on a bad signature, and is idempotent via the provider event ledger. A browser redirect is never trusted.

---

## Notifications

### `GET /api/notifications`
Auth. Returns `{ items, unread }` for the current user, newest first.

### `POST /api/notifications/read-all`
Auth. Marks all as read.

### `PATCH /api/notifications/:id/read`
Auth. Marks one notification as read. Only the owner can update it.

---

## Analytics

### `GET /api/analytics/patient`
Auth. Real data derived from the patient's published reports:

```json
{
  "data": {
    "counts": { "total_bookings": 3, "reports_available": 2, "upcoming_collections": 1, "unread_notifications": 2 },
    "series": [
      {
        "key": "haemoglobin__g-dl",
        "parameter": "Haemoglobin",
        "unit": "g/dL",
        "testName": "Complete Blood Count (CBC)",
        "points": [{ "date": "2026-11-11", "value": 13.8, "referenceMin": 13, "referenceMax": 17, "flag": "normal", "reportId": "uuid" }],
        "latestFlag": "normal",
        "latestValue": 13.8,
        "latestDate": "2026-11-11"
      }
    ],
    "recent_results": [],
    "disclaimer": "..."
  }
}
```

Empty arrays/zeros are real empty states, not placeholders.

---

## Admin (all routes require `role = admin`)

### Analytics and operations

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/analytics` | `{ overview, charts, test_options, report_status }`. `overview` includes counts (patients, tests, bookings by confirmed/completed/cancelled/pending, pending/published reports, payments awaiting verification), `todays_schedule`, `pending_queue`, and `recent_bookings` / `recent_patients` / `recent_reports` |
| GET | `/api/admin/patients?search&city&status&page&pageSize` | Patient directory with booking/report counts, filters (`status` = `active` \| `inactive`) and the distinct `cities` list |
| GET | `/api/admin/patients/:id` | Patient details + recent bookings/reports |
| PATCH | `/api/admin/patients/:id` | Body: `{ fullName?, phone?, dateOfBirth?, addressLine?, city?, emergencyContact?, isActive? }`. Authorised patient correction; audited as `patient.updated` |
| GET | `/api/admin/audit?search&action&entityType&page&pageSize` | Append-only audit log |
| GET | `/api/admin/settings` | `{ settings }` |
| PATCH | `/api/admin/settings` | Update laboratory settings (audited) |
| GET | `/api/admin/export/bookings?search&status&category&dateFrom&dateTo` | Filter-aware CSV export (up to 2,000 rows, audited) |
| GET | `/api/admin/export/patients?search&city&status` | CSV export of the patient directory (audited) |
| GET | `/api/admin/export/reports?status&search` | CSV export of the report pipeline (audited) |
| GET | `/api/admin/export/audit?search&action&entityType` | CSV export of the activity log (audited) |

CSV responses use `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment` and a UTF-8 BOM. Cells are escaped and spreadsheet formula prefixes are neutralised. All export routes require an authenticated administrator.

Settings body:

```json
{
  "slotWindows": [{ "key": "morning", "label": "Morning", "start": "08:00", "end": "10:00", "capacity": 6 }],
  "closedWeekdays": [7],
  "bookingHorizonDays": 21,
  "allowPatientCancellation": true,
  "supportEmail": "support@skylab.example",
  "supportPhone": "+92 300 0000000",
  "supportHours": "Monday to Saturday, 8:00 AM – 6:00 PM (PKT)"
}
```

### Bookings

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/api/admin/bookings?search&status&category&dateFrom&dateTo&page&pageSize` | – | Queue/list with counts |
| GET | `/api/admin/bookings/:id` | – | Full detail incl. patient contact and report versions |
| POST | `/api/admin/bookings/:id/approve` | `{ collector?, note? }` | `pending_review` → `approved` or `collector_assigned` |
| POST | `/api/admin/bookings/:id/reject` | `{ reason }` | `pending_review` → `rejected` |
| PATCH | `/api/admin/bookings/:id/status` | `{ status, note?, cancellationReason? }` | Forward transitions (adjacent or skip ahead); `409` otherwise |
| PATCH | `/api/admin/bookings/:id/schedule` | `{ slotId, note? }` | Capacity-checked reschedule |
| PATCH | `/api/admin/bookings/:id/collector` | `{ collector }` | Assign/change collector |
| PATCH | `/api/admin/bookings/:id/notes` | `{ adminNotes }` | Internal only, never shown to patients |
| POST | `/api/admin/bookings/:id/reports` | `multipart/form-data` field `file` | PDF/PNG/JPEG, ≤10 MB, magic-byte checked |

Allowed status transitions (all others return `409`). Once a booking is approved, staff may advance one stage at a time or skip ahead to any later workflow stage; `report_ready` and `completed` always require a published report.

```
pending_review → approved | rejected | cancelled
approved → collector_assigned | sample_collected | received_at_lab | processing | report_ready* | completed* | cancelled
collector_assigned → sample_collected | received_at_lab | processing | report_ready* | completed* | cancelled
sample_collected → received_at_lab | processing | report_ready* | completed* | cancelled
received_at_lab → processing | report_ready* | completed* | cancelled
processing → report_ready* | completed* | cancelled
report_ready → completed*
completed → (none)

* requires a published report; ending states rejected/cancelled allow no further transitions.
```

### Tests and categories

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/api/admin/tests` | – | All tests + categories |
| POST | `/api/admin/tests` | Test fields | Create test |
| PATCH | `/api/admin/tests/:id` | Partial test fields | Update test |
| PATCH | `/api/admin/tests/:id/status` | `{ isActive }` | Enable/disable a test |
| DELETE | `/api/admin/tests/:id` | – | Delete a test only when no booking references it (`409` otherwise; disable it instead). Audited as `test.deleted` |
| POST/PATCH | `/api/admin/tests/categories[/:id]` | Category fields | Manage categories |

### Reports

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/api/admin/reports?status&search&page&pageSize` | – | Pipeline list with status and result counts |
| GET | `/api/admin/reports/:id` | – | Full report incl. structured results |
| PATCH | `/api/admin/reports/:id/results` | `{ items: [...] }` | Replace structured results; flags recomputed |
| POST | `/api/admin/reports/:id/publish` | `{}` | Publish, supersede previous version, notify patient |

Result item:

```json
{
  "parameterName": "Haemoglobin",
  "testName": "Complete Blood Count (CBC)",
  "valueNumeric": 13.8,
  "valueText": "",
  "unit": "g/dL",
  "referenceMin": 13,
  "referenceMax": 17,
  "referenceText": "",
  "comment": ""
}
```

A numeric **or** text value is required per row. `referenceMin ≤ referenceMax` when both are present. Flag is computed as `low`, `normal`, `high` or `unknown`.

Report rules:
- Published/superseded versions cannot be edited (`409`); upload a new version instead.
- Only one non-published draft per booking — publish or continue it before uploading another.
- Publishing requires the booking not to be cancelled/rejected.
- Publishing sets the booking to `report_ready` and creates a patient notification.
- Results and the official file are prepared manually by laboratory staff; patients see only published reports.

### Payments

All routes require `role = admin`. Amounts are read from the payment ledger; these routes never accept a client-supplied total.

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/api/admin/payments/metrics` | – | Real collection/verification/refund metrics |
| GET | `/api/admin/payments?search&status&mode&page&pageSize` | – | Payment table with metrics |
| GET | `/api/admin/payments/:id` | – | Full payment detail, evidence and event history |
| GET | `/api/admin/payments/:id/receipt` | – | Short-lived private receipt link |
| POST | `/api/admin/payments/:id/verify` | `{ note? }` | Verify a `pending_verification` manual payment (once) |
| POST | `/api/admin/payments/:id/reject` | `{ reason }` | Reject manual evidence with a required reason |
| POST | `/api/admin/payments/:id/gateway-status` | – | Re-check a gateway payment when configured |
| POST | `/api/admin/payments/:id/refund` | `{ reason }` | Move a paid payment to `refund_pending` |
| POST | `/api/admin/payments/:id/refund-complete` | `{ confirmationReference, note? }` | Record a confirmed refund |

Rules:
- Verification is only valid from `pending_verification` and only for manual payments; repeat verification returns `409`.
- Rejections require a reason and notify the patient.
- `refund_pending → refunded` requires a real Easypaisa confirmation reference; SkyLab never claims a refund without it.
- Every action writes a payment event and an audit log entry.
- With `PAYMENT_REQUIRED=true`, booking approval returns `409` until the latest payment is `paid`.

### Tests and categories

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/admin/tests?search&category&sampleType` | – (includes inactive; also returns categories) |
| GET | `/api/admin/tests/categories` | – |
| POST | `/api/admin/tests` | Test input (camelCase) |
| PATCH | `/api/admin/tests/:id` | Partial test input |
| PATCH | `/api/admin/tests/:id/status` | `{ isActive }` |
| POST | `/api/admin/tests/categories` | `{ name, slug?, description?, sortOrder?, isActive? }` |
| PATCH | `/api/admin/tests/categories/:id` | Partial category |

Test input: `testCode`, `name`, `categoryId`, `description`, `purpose`, `sampleType`, `preparationInstructions`, `fastingRequired`, `fastingHours`, `turnaroundHours`, `price`, `disclaimer`, `isActive`.

### Schedule / slots

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/api/admin/slots?from&to` | – | Range view including disabled slots with occupancy |
| POST | `/api/admin/slots` | `{ slotDate, startTime, endTime, label, capacity, isEnabled? }` | Add a window |
| POST | `/api/admin/slots/generate` | `{ from, to }` | Generate from default windows, skipping closed weekdays |
| PATCH | `/api/admin/slots/date/:date` | `{ isEnabled }` | Open/close all windows on a date |
| PATCH | `/api/admin/slots/:id` | `{ label?, capacity?, isEnabled? }` | Edit a window |
| DELETE | `/api/admin/slots/:id` | – | Delete only if it has no bookings |

---

## Signed file links

### `GET /api/files/:token`

Local-storage mode only. Verifies the HMAC signature and expiry (5 minutes), then streams the private file with `Content-Disposition: attachment`, `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. The token is created only after the API has verified ownership/publication. Supabase mode uses signed storage URLs instead.

---

## Example: complete report publication

```bash
# 1. Admin signs in
curl -s -X POST http://localhost:5000/api/auth/dev-login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@skylab.local"}'

# 2. Upload the official file
curl -s -X POST http://localhost:5000/api/admin/bookings/$BOOKING_ID/reports \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@report.pdf;type=application/pdf"

# 3. Enter structured values
curl -s -X PATCH http://localhost:5000/api/admin/reports/$REPORT_ID/results \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"items":[{"parameterName":"Haemoglobin","valueNumeric":13.8,"unit":"g/dL","referenceMin":13,"referenceMax":17}]}'

# 4. Publish the reviewed report
curl -s -X POST http://localhost:5000/api/admin/reports/$REPORT_ID/publish \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{}'

# 5. Patient sees only the published version and gets a short-lived link
curl -s http://localhost:5000/api/reports/$REPORT_ID \
  -H "Authorization: Bearer $PATIENT_TOKEN"
curl -s http://localhost:5000/api/reports/$REPORT_ID/download \
  -H "Authorization: Bearer $PATIENT_TOKEN"
```
