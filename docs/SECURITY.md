# SkyLab Security & Privacy

SkyLab handles medical booking data and private laboratory reports. This document describes the controls implemented in the codebase, the trust boundaries, and the operational checklist for a real deployment.

> SkyLab is an FYP demonstration. For clinical production use it would also require a formal risk assessment, penetration testing, clinical governance, data-processing agreements and jurisdiction-specific compliance review (e.g. HIPAA/GDPR/local health regulation).

---

## 1. Trust boundaries

```
Browser (untrusted)
  - holds Supabase access token or local dev JWT
  - never supplies user id or role
        |
        v
Express API (trusted)
  - verifies token, loads profile + role from DB
  - enforces ownership and workflow rules
  - signs file URLs, calls AI provider, writes audit log
        |
        +--> PostgreSQL / Supabase (RLS as defence in depth)
        +--> Private file storage
        +--> AI provider (minimal, structured data only)
```

Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`, `DEV_AUTH_SECRET`) exist only in server environment variables. No secret is exposed through `/api/config`, `VITE_*` variables or client bundles.

---

## 2. Authentication

### Production (Supabase Auth)
- Google OAuth is handled by Supabase. The SPA receives a Supabase session.
- The API calls `supabase.auth.getUser(token)` for every protected request. Tokens are never trusted without server-side verification.
- The token's user id is used to look up `profiles`. Roles are always read from the database.
- New users are provisioned as `patient` by `ensureProfile`. The client cannot choose a role.
- Administrator promotion is limited to:
  - emails in `ADMIN_EMAILS` (environment-controlled), or
  - the server-side command `npm run db:admin -- email`.
- Deactivated profiles (`is_active = false`) are rejected with `403`.

### Local development
- A signed HS256 JWT (`jose`) is issued by `POST /api/auth/dev-login`.
- The route exists only when Supabase is not configured, `NODE_ENV !== production`, and `AUTH_DEV_MODE !== false`.
- Production startup is refused if dev auth would be the only auth mode.
- The UI labels this mode clearly; it is not presented as Google sign-in.

### Session handling
- The client attaches `Authorization: Bearer …` to every API call.
- `401` responses clear the session and return the user to sign-in.
- Logout clears the client session. Supabase session revocation is handled by Supabase.

---

## 3. Authorization

Authorisation is enforced in the API **before** data access:

| Area | Rule |
| --- | --- |
| Patient bookings | `authenticate`; queries filter by `patient_id = req.user.id`. Cross-patient reads return `404`, not `403`, to avoid leaking existence. |
| Patient reports | Auth + ownership + `status = 'published'`. Draft, review and superseded versions return `404`. |
| Admin routes | `authenticate` + `requireAdmin` on the whole `/api/admin` router. |
| Files | Ownership/publication is verified before signing. The signature is HMAC-protected and expires in 5 minutes. |
| Notifications | Owner-only updates; `user_id = req.user.id` in every query. |
| Audit log | Admin-only reads; no application write path from the browser. |
| Profile | Only the current user's profile and patient details are writable. |

Role checks are repeated in services/routes where the action is sensitive (reports, booking transitions). The frontend route guards are UX only; the API is authoritative.

### Supabase RLS (defence in depth)
`server/src/db/policies.ts` enables RLS and defines policies for every table plus private storage. Patients can select only their own rows and only published reports/results. Admin policies use the `is_admin()` `SECURITY DEFINER` function that checks `profiles.role` and `is_active`. Storage access is through signed URLs; the bucket is private and has no public read policy.

RLS is applied automatically on Supabase by `npm run db:migrate`. It is not available on PGlite, where the API checks above remain the enforcement layer.

---

## 4. Report privacy

- **Private storage.** Production: private Supabase bucket (`medical-reports`). Local: `server/.data/reports`, outside the client build.
- **Signed, short-lived access.** Downloads require a freshly issued URL:
  - Supabase: `createSignedUrl(key, 300)`.
  - Local: HMAC-SHA256 token containing the object key and expiry, verified with constant-time comparison.
- **No path leakage.** `storage_path`, `uploaded_by` and `reviewed_by` are stripped from patient responses. Admin responses may include the path for operational purposes, but never raw file bytes.
- **Ownership check before signing.** A patient can only obtain a URL for their own `published` report. A leaked URL still expires in 5 minutes and is not enumerable.
- **No public bucket.** Do not add public read policies to `medical-reports`.
- **Immutable versions.** Published versions cannot be edited. Corrections create a new version; the prior published version becomes `superseded` and is hidden from the patient. The database enforces at most one `published` row per booking with a partial unique index.
- **Transactional publication.** Supersede + publish + booking update + history + notification + audit happen atomically; a failure cannot leave two live versions or a half-published report.
- **Download headers.** `Content-Disposition: attachment`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.

### Upload validation
- Allowed: PDF, PNG, JPEG only.
- Maximum size: `MAX_UPLOAD_MB` (default 10 MB), enforced by Multer and the error handler (`413`).
- **Extension + declared MIME + magic bytes** must all agree. A renamed HTML/EXE file is rejected even if the extension says `.pdf`.
- Filenames are sanitised; the storage key includes patient id, booking id, version and a random UUID, preventing collisions and traversal.
- Uploads are admin-only and attached to a real booking that is not cancelled/rejected.

---

## 5. Payments and financial integrity

Easypaisa payments are server-authoritative and are kept separate from booking/report state.

- **Amounts are never client-supplied.** `payableTotal()` sums immutable `booking_tests.price` snapshots plus the configured home collection fee. Missing/zero prices or a non-positive total are rejected (`400`) rather than guessed. The result is stored on `payments.amount`.
- **One paid payment per booking.** A partial unique index (`payments_one_paid_per_booking`) and unique indexes on provider/submitted transaction references prevent double-settling and reference reuse.
- **Manual evidence is not approval.** `POST /api/payments/:id/submit` can only move a manual payment to `pending_verification`. Only an admin `verify` route can mark it `paid`; duplicates are rejected (`409`). Submitting a receipt never publishes a report or bypasses booking approval.
- **Ownership and roles.** Patients can read only their own payments and receipts; all admin payment routes sit behind `requireAdmin`. Admin verify/reject is limited to `pending_verification` manual payments.
- **Gateway trust boundary.** Callbacks are mounted with `express.raw` before JSON parsing and verified with HMAC-SHA256 over the exact raw body using `EASYPAISA_WEBHOOK_SECRET`. When the gateway is not configured the endpoint returns `503`; a missing/invalid signature returns `401`; unknown references or amount/currency mismatches are rejected. `payment_gateway_events.provider_event_id` is unique, so duplicate callbacks are ignored. A browser success redirect is never trusted.
- **Refund honesty.** Closing a paid booking writes `refund_pending`. `refunded` requires an admin `refund-complete` action with a real Easypaisa confirmation reference; the UI never claims money was returned earlier.
- **Payment approval gate.** With `PAYMENT_REQUIRED=true`, `approveBooking` returns `409` until the latest payment is `paid`. The default is `false` for compatibility.
- **Audit.** Every payment event and admin decision appends `payment_events` and `audit_logs` rows.

### Payment receipt storage
- Receipts use a **separate private bucket/prefix** (`payment-receipts`), never the report bucket.
- Allowed: PDF, PNG, JPEG; size limited by `MAX_PAYMENT_RECEIPT_MB` (default 5 MB).
- Extension + declared MIME + **magic bytes** must agree; renamed files are rejected.
- Storage keys include patient id, payment id and a random UUID; filenames are sanitised.
- Patients can sign only their own receipt; admins can sign any. Links are short-lived (5 minutes) and non-enumerable.
- `receipt_storage_path` is stripped from patient payment responses; only `receipt_available` and metadata are returned.

---

## 6. AI-assisted explanations

The AI feature is deliberately constrained:

1. **Structured data only.** The prompt is built from test names, parameter names, numeric/text values, units, reference ranges, computed flags and laboratory comments. Nothing else.
2. **No patient identifiers.** Names, emails, phone numbers, addresses, dates of birth, booking references, report file names, tokens and unrelated history are not included. Values are length-clamped (results ≤ 60).
3. **Server-side key.** `AI_API_KEY` never reaches the browser. Requests use an OpenAI-compatible endpoint with a configurable timeout.
4. **Strict output validation.** The response must be a single JSON object matching the Zod `aiExplanationSchema` (summary, arrays, disclaimer, length limits). Invalid JSON or schema failures are rejected (`AI_INVALID_RESPONSE`).
5. **Draft only.** Generated text is stored as `ai_draft` with status `ai_review_pending`. It is never patient-visible.
6. **Human approval required.** An administrator must edit/save and explicitly approve. Approval copies the reviewed object to `ai_approved` and moves the report to `awaiting_admin_publication`.
7. **Graceful unavailability.** Missing configuration → `503 AI_NOT_CONFIGURED`; provider errors/timeouts → `503` with a clear message. The UI disables generation and explains that manual explanations/publication still work.
8. **No silent publication.** AI approval does not publish the report; publishing is a separate explicit action.
9. **Disclaimers.** The schema requires a medical disclaimer, and the patient UI repeats that the explanation is informational and not a diagnosis.

Operational note: provider error responses are logged with a 300-character snippet for debugging. Prompts themselves are not logged by the API. Review provider data-retention settings before sending any clinical data in a real deployment.

---

## 7. Input validation and output safety

- Every mutating route validates params, query and body with Zod (`validate` middleware). Unknown keys are rejected on strict schemas.
- UUIDs, dates, times, enums, phone numbers and text lengths are constrained.
- Structured result rows require a numeric or text value; reference min ≤ max.
- JSON bodies are limited to 1 MB; uploads to `MAX_UPLOAD_MB`.
- Error responses never include SQL, stack traces or internal paths. Unexpected errors become a generic `INTERNAL_ERROR`; details are logged server-side.
- The SPA renders text through React (auto-escaping). No `dangerouslySetInnerHTML` is used for report or explanation content.

---

## 8. Transport, headers and rate limits

- **Helmet** is enabled with `x-powered-by` disabled and cross-origin resource policy `same-site`. CSP is disabled at the app layer; set a strict CSP at your reverse proxy/CDN (the app uses no third-party script tags, so a self-only policy is feasible; Three.js/Framer Motion need inline styles, so allow `style-src 'self' 'unsafe-inline'`).
- **CORS** allows only `CLIENT_ORIGIN` (comma-separated list) and rejects others with `403 CORS_DENIED`. Credentials are not used; auth is via Bearer token.
- **Rate limits** (skipped only in tests):
  - API: 900 requests / 15 min per IP.
  - Sign-in: 40 attempts / 10 min per IP.
  - Writes: 120 requests / 10 min per IP.
- Request logs contain method, path, status and duration only — **not query strings or bodies**, which may contain patient data.
- Reverse proxy should terminate TLS, enforce HTTPS, add HSTS and a strict CSP.

---

## 9. Secrets and configuration

| Secret | Exposure | Notes |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Bypasses RLS; never ship to browser |
| `SUPABASE_ANON_KEY` | Public | Safe by design, relies on RLS |
| `AI_API_KEY` | Server only | Never in `VITE_*` |
| `DEV_AUTH_SECRET` | Server only | Signs dev JWTs and local file URLs; use a long random value even in production |
| `DATABASE_URL` | Server only | Contains DB password |

- `.env` is git-ignored; only `.env.example` is committed.
- Startup validates environment variables and fails fast on invalid or unsafe production combinations (no Supabase Auth/Storage, no `DATABASE_URL`).
- Rotate keys immediately if a `.env` is ever committed or shared.

---

## 10. Audit trail

- Privileged actions write an `audit_logs` row: booking decisions, status changes, reschedules, collector assignment, notes, report upload/results/AI/publish, test/category/slot/settings changes, and payment initiation/verification/rejection/refunds.
- Rows are append-only from the application: there is no update or delete endpoint.
- Each row stores actor id, denormalised email/role, action, entity type/id, JSON metadata and timestamp.
- Audit metadata deliberately excludes file bytes and clinical values.
- The audit page is admin-only; patients never see it.

---

## 11. Availability and integrity

- Booking capacity is enforced with a serialized transaction and `SELECT … FOR UPDATE` on the slot row, followed by a fresh occupancy count. Two patients cannot take the last place.
- Status transitions are validated against an explicit map; illegal moves return `409`.
- `report_ready` requires a published report.
- Published reports are immutable and versioned; the partial unique index prevents multiple live versions.
- Database constraints cover roles, statuses, capacities, window ordering, versions, uniqueness and foreign keys.
- Payment integrity is enforced by a unique paid-payment-per-booking index and unique transaction-reference indexes; gateway callbacks are idempotent and verified.
- Health endpoint reports database reachability; structured logs capture unexpected failures.

---

## 12. Production checklist

- [ ] `NODE_ENV=production` with Supabase Auth + Storage + Postgres configured.
- [ ] Strong random `DEV_AUTH_SECRET` (local file links are still HMAC-signed with it).
- [ ] `ADMIN_EMAILS` restricted after bootstrap; verify admin list in `profiles`.
- [ ] RLS policies applied and tested in Supabase SQL editor.
- [ ] `medical-reports` bucket private; no public read policy.
- [ ] `payment-receipts` bucket private; verify RLS/policies and short-lived receipt links.
- [ ] Configure `EASYPAISA_RECEIVING_NUMBER` / account title and confirm manual verification staffing.
- [ ] Only enable `PAYMENT_MODE=gateway` with real merchant credentials and official provider docs; keep `EASYPAISA_WEBHOOK_SECRET` server-side.
- [ ] HTTPS + HSTS + strict CSP at the proxy.
- [ ] `CLIENT_ORIGIN` exactly matches the deployed origin.
- [ ] Database backups and point-in-time recovery enabled.
- [ ] AI provider retention/training settings reviewed; key restricted and rotated.
- [ ] Logs shipped to a protected store, accessible to authorised staff only.
- [ ] `npm test`, `npm run typecheck`, `npm run build` pass in CI.
- [ ] Penetration test / clinical safety review before real patient use.

---

## 13. Reporting a vulnerability

For a real deployment, publish a security contact and a coordinated-disclosure policy. In this project, do not open a public issue containing patient data, credentials or exploit details; contact the maintainer privately with reproduction steps and affected versions.
