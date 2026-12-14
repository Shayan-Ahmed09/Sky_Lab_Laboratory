# SkyLab Diagnostics

SkyLab is a full-stack diagnostic-laboratory platform for booking home sample collections, managing the laboratory workflow, publishing private medical reports, and explaining results with an administrator-approved, AI-assisted summary.

The project is designed to run **with zero external configuration** for local evaluation. With no `.env` file it uses an embedded PostgreSQL database (PGlite), private local file storage and a clearly labelled development sign-in. Supplying Supabase and AI credentials switches the same application to the production integrations without code changes.

**Live deployment:** <https://skylab-lime.vercel.app> — Vercel frontend + serverless API, Supabase Postgres/Auth/Storage. Sign-in accepts an email/password account or Google (once the Google provider is enabled in Supabase). Demonstration accounts and the seeded dataset are described in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## 1. Feature overview

### Public
- Marketing landing page with a real 3D hero scene.
- Public test catalogue, category filters, search, preparation instructions and prices.
- Public test detail pages. Booking always requires authentication.
- Sign-in with Google (Supabase Auth), email/password, or the local development sign-in. Patients can create their own account from the login page.

### Patient portal (`/dashboard`)
- Dashboard with live counts, current booking, latest published report and recent results.
- Four-step booking wizard: tests → collection window → patient/address details → review. Includes preparation acknowledgement and capacity-safe submission.
- Booking history with status filters, search and a per-booking timeline.
- Cancellation before collector assignment (configurable by the laboratory).
- **Easypaisa checkout**: server-calculated PKR total, receiving number with copy button, booking reference, transaction-ID submission with an optional private receipt screenshot, live verification status and retry/re-submission.
- My payments page with status filters and search; the booking detail shows the payable total, collection fee and payment state.
- Published reports only: structured result table with flags, approved explanation, signed download link and report version.
- Result-trend charts across published reports (Recharts), with empty states when no numeric data exists.
- Notifications, profile and collection-detail management.

### Administrator portal (`/admin`)
- Operations dashboard: pending queue, today's schedule, KPI cards and DB-driven charts.
- Booking workflow: approve, reject, reschedule, assign collector, advance status, internal notes, upload report versions.
- Report pipeline: status tabs with counts, structured-results editor, automatic reference flags, AI draft generation, manual editing, explicit approval and publication.
- Test and category CRUD, activation toggles.
- Schedule management: generate windows from defaults, close/open a date, add/edit/delete slots and capacity.
- Patient directory and patient detail with booking/report history.
- **Payment verification**: real collection metrics, searchable/filterable payment table, private receipt review, verify/reject with reason, refund-pending and refund-complete actions, gateway status retry and full payment history/audit.
- Append-only audit log with filters and metadata.
- Laboratory settings: default windows, closed weekdays, booking horizon, patient cancellation, support contact and Easypaisa/payment configuration.

### Privacy and safety
- Reports are stored in a private bucket (or private local directory) and served only through **short-lived signed URLs** after a server-side ownership check.
- Patients can only read their own **published** reports. Superseded versions remain stored for audit but are not patient-visible.
- A partial unique index guarantees one published report per booking, and each upload creates an immutable new version.
- AI explanations are generated only from structured values entered by an administrator. No names, emails, phone numbers, addresses or booking references are sent to the provider.
- AI output is validated with Zod, saved as a draft, and never shown to a patient until an administrator edits/approves it.
- Patients are auto-provisioned as `patient`. Administrator role is assigned only by `ADMIN_EMAILS` or a server-side database command — never by the browser.
- Payment receipts use a **separate private bucket**, are validated by MIME type + magic bytes, and are served only via short-lived signed URLs after an ownership/role check.
- Manual payment submissions are evidence only: they enter `pending_verification` and can never be approved by the browser or by the act of uploading a receipt.

---

## 2. Technology

| Layer | Stack |
| --- | --- |
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS, React Router 6, TanStack Query 5, Framer Motion, React Three Fiber/Drei, Recharts, React Hook Form + Zod, Lucide |
| Backend | Node.js, Express 4, TypeScript, Zod validation, `jose` JWTs, Multer |
| Database | PostgreSQL — Supabase in production, embedded PGlite locally |
| Auth | Supabase Auth (Google OAuth) in production; signed dev JWTs locally |
| Storage | Supabase private storage bucket in production; private local filesystem locally |
| AI | Any OpenAI-compatible `/chat/completions` endpoint, server-side only |
| Tests | Vitest + Supertest (API), Vitest + Testing Library (client), Playwright (E2E smoke) |

---

## 3. Quick start (local, zero configuration)

Requirements: **Node.js 20+** and npm 10+.

```bash
npm install
npm run db:setup     # apply schema + seed catalogue, slots and demo data
npm run dev          # API on :5000, web on :5173
```

Open <http://localhost:5173>.

> `npm run db:setup` only needs to be run once. The local database lives in `server/.data/pglite`. Stop the dev server before running `db:*` commands in local mode — PGlite allows a single process to open the directory at a time. Use `npm run db:reset` to wipe and reseed it.

### Demo sign-in

The login page shows one-click demo accounts when development sign-in is enabled:

| Role | Email | Notes |
| --- | --- | --- |
| Administrator | `admin@skylab.local` | Dr. Hamza Malik |
| Patient | `shayan@example.com` | Active booking and trend history |
| Patient | `ahmed@example.com` | Published reports |
| Patient | `ayesha@example.com` | New account with no data |

You can also type any email in the form. New users are provisioned as patients. Demo data is synthetic and is only seeded outside production.

On the Supabase deployment the demo accounts above sign in with the password `demo123456`, and the login page also offers **Create a patient account** so real patients can register themselves.

### Useful scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run API and web app together |
| `npm run dev:server` / `npm run dev:client` | Run one side only |
| `npm run build` | Typecheck and build server + client |
| `npm run typecheck` | TypeScript only |
| `npm test` | Server API suite + client unit suite |
| `npm run test:e2e` | Playwright smoke tests (needs browsers installed) |
| `npm run db:migrate` | Apply schema (and Supabase RLS policies when configured) |
| `npm run db:seed` | Migrate + seed catalogue, slots, admins and demo data |
| `npm run db:seed -w server -- --no-demo` | Seed without synthetic demo bookings/reports |
| `npm run db:demo-users` | Create the demo Supabase Auth accounts (password `demo123456`) |
| `npm run db:reset` | (development) Wipe and reseed with demo data |
| `npm run db:admin -- you@example.com` | Provision an administrator profile |
| `npm run db:sql` | Regenerate `supabase/migrations/20260101000000_init.sql` |
| `npm run start:server` | Run the built API (`server/dist`) |

### Demo data

- 17 laboratory tests across 4 categories.
- Three patients with bookings in different workflow stages and published reports (including versioning).
- Generated collection slots for the configured horizon.
- Notifications, audit records and structured results with reference ranges.

All demo content is clearly presented as demonstration data and is not created when `NODE_ENV=production` and `db:seed --no-demo` is used.

---

## 4. Architecture

```
client/ (React SPA)
  pages/public | pages/patient | pages/admin
  services/api.ts  -> typed fetch client (Bearer token)
  AuthContext      -> Supabase session OR local dev token
        |
        |  /api  (Vite dev proxy; same-origin in production)
        v
server/ (Express API)
  middleware: helmet, cors, rate limits, auth, validation, logging
  routes -> services -> repositories -> PostgreSQL
  services/ai.service.ts        OpenAI-compatible provider + Zod
  services/storage.service.ts   Supabase private bucket | local private files
  db/adapter.ts                 PGlite | pg (same SQL)
  db/schema.ts                  portable schema (source of truth)
  db/policies.ts                Supabase RLS + storage policies
        |
        +-- Supabase Postgres / Auth / Storage  (production)
        +-- PGlite + local files                (zero-config local mode)
```

Key design points:

- **One SQL schema.** `server/src/db/schema.ts` runs on both PGlite and Supabase Postgres.
- **Server-authoritative identity.** The browser never supplies a user id or role. Tokens are verified, then the role is read from `profiles`.
- **Transactions for capacity and publication.** Booking creation locks the slot row (`FOR UPDATE`) and recounts active bookings before inserting. Publication supersedes older versions and updates the booking in one transaction.
- **Local mode is honest.** The UI shows a “development sign-in” banner and demo badges; it never claims a real Google/Supabase session when none exists.

### Project layout

```
client/
  src/components/{ui,layout,domain,brand}
  src/pages/{public,patient,admin}
  src/services/api.ts          Typed API client
  src/lib/{utils,supabase}.ts
  src/types/index.ts
  e2e/                         Playwright smoke spec
server/
  src/db/{schema,policies,migrate,seed,cli,adapter}.ts
  src/repositories/            SQL access
  src/services/                Business rules (booking, report, AI, storage, analytics)
  src/routes/                  Express route definitions
  src/validators/              Zod request schemas
  src/__tests__/api.test.ts    API integration suite (fresh in-memory DB)
docs/
  ERD.md  API.md  SECURITY.md  PAYMENTS.md
  SUPABASE_SETUP.md  GITHUB.md
supabase/migrations/           Generated SQL for Supabase CLI
```

---

## 5. Configuration

Copy `.env.example` to `.env` in the repository root. Vite reads the same file (`envDir`), and the server loads it at startup. **Never put secrets in `VITE_*` variables.**

### Core

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | – | `development` / `test` / `production` |
| `PORT` | – | API port (default `5000`) |
| `CLIENT_ORIGIN` | – | Allowed browser origin(s), comma-separated |
| `APP_NAME` | – | Display name |
| `APP_TIMEZONE` | – | IANA timezone for slots/date logic (default `Asia/Karachi`) |
| `APP_URL` | prod | Public API base URL used in signed download links |
| `VITE_API_BASE_URL` | prod | Leave empty for the dev proxy; set when the API is on another origin |

### Database and Supabase

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | Supabase Postgres URI. Empty → PGlite. |
| `DATABASE_SSL` | Force SSL (auto-enabled for non-local URLs) |
| `PGLITE_DIR` | Local PGlite directory (default `server/.data/pglite`) |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | Publishable key or legacy public anon key (safe for the browser). `SUPABASE_PUBLISHABLE_KEY` is accepted as an alias. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only.** Secret key or legacy service-role key. `SUPABASE_SECRET_KEY` is accepted as an alias. |
| `SUPABASE_STORAGE_BUCKET` | Private bucket name (default `medical-reports`) |

### Auth, files and AI

| Variable | Description |
| --- | --- |
| `AUTH_DEV_MODE` | Local sign-in. Auto-disabled in production. |
| `DEV_AUTH_SECRET` | HMAC secret for local JWTs and signed file links |
| `ADMIN_EMAILS` | Comma-separated emails promoted to admin on sign-in |
| `MAX_UPLOAD_MB` | Report upload limit (default `10`) |
| `STORAGE_DIR` | Local private report directory |
| `AI_PROVIDER` | Label only (default `openai-compatible`) |
| `AI_BASE_URL` | OpenAI-compatible base URL |
| `AI_API_KEY` | **Server only.** Empty disables AI with a graceful 503. |

### Easypaisa payments

| Variable | Description |
| --- | --- |
| `PAYMENT_MODE` | `manual` (default) or `gateway`. Gateway falls back to manual unless configured. |
| `EASYPAISA_RECEIVING_NUMBER` | Receiving mobile wallet number (default `03113496516`). Editable in admin settings. |
| `EASYPAISA_ACCOUNT_TITLE` | Account title shown to patients |
| `PAYMENT_CURRENCY` | `PKR` (fixed) |
| `PAYMENT_REQUIRED` | Require a verified payment before staff can approve a booking (default `false`) |
| `HOME_COLLECTION_FEE_PKR` | Server-side fee added to snapshotted test prices (default `0`) |
| `MAX_PAYMENT_RECEIPT_MB` | Private receipt upload limit (default `5`) |
| `PAYMENT_RECEIPT_BUCKET` | Private receipt bucket (default `payment-receipts`) |
| `EASYPAISA_CHECKOUT_URL` | Merchant-hosted checkout URL from the official provider docs |
| `EASYPAISA_STATUS_URL` | Provider server-to-server status endpoint |
| `EASYPAISA_HASH_KEY` | Provider signature key, if required by the integration |
| `EASYPAISA_WEBHOOK_SECRET` | Shared secret for HMAC-SHA256 webhook verification |
| `EASYPAISA_MERCHANT_ID` / `STORE_ID` / `USERNAME` / `PASSWORD` / `API_BASE_URL` | Optional merchant credentials |

> Manual mode needs **no** third-party credentials. The official gateway is only considered configured when a checkout URL and webhook secret are present, and SkyLab never invents endpoints or fields. See [Easypaisa payments](docs/PAYMENTS.md).
| `AI_MODEL` | Model id, e.g. `gpt-4o-mini` |
| `AI_TIMEOUT_MS` | Provider timeout |

### Local vs Supabase behaviour

| Capability | Local (no env) | Supabase configured |
| --- | --- | --- |
| Database | PGlite file in `server/.data` | Supabase Postgres |
| Sign-in | Email dev-login, signed JWT | Supabase Auth / Google OAuth |
| Report storage | `.data/reports` private files | Private Supabase Storage bucket |
| Download | HMAC-signed 5-minute `/api/files/:token` | Supabase signed URL (5 min) |
| RLS | Not available on PGlite; API checks still enforced | Policies from `db/policies.ts` |
| AI | Disabled unless key/model set | Same, configured server-side |

### AI provider

Any endpoint that implements `POST {AI_BASE_URL}/chat/completions` works (OpenAI, Azure-compatible gateways, OpenRouter, local servers). When `AI_API_KEY` or `AI_MODEL` is missing:

- `GET /api/admin/reports/ai-status` returns `{ configured: false }`.
- The admin UI disables generation and explains how to configure it.
- `POST /api/admin/reports/:id/ai-review` returns `503 AI_NOT_CONFIGURED`.
- Administrators can still write an explanation manually, approve it, and publish the report without AI.

---

## 6. Production deployment with Supabase

1. **Create a Supabase project** and copy the project URL, anon/publishable key and service-role/secret key. Use the **Session pooler** connection string if the direct database host is not reachable on your network.
2. **Database.** Put the connection string in `DATABASE_URL`. Apply the schema:
   ```bash
   npm run db:migrate        # applies schema, RLS policies, auth trigger and private buckets
   npm run db:seed -w server -- --no-demo
   ```
   Demo bookings and synthetic profiles are skipped automatically on Supabase.
   Alternatively generate SQL for the Supabase CLI:
   ```bash
   npm run db:sql
   supabase db push
   ```
3. **Auth.** Enable the Google provider in Supabase Auth and add your site URL plus `https://your-domain/auth/callback` as a redirect URL. The SPA handles the OAuth callback at `/auth/callback`.
4. **Storage.** The migration creates the private `medical-reports` and `payment-receipts` buckets; the server also verifies the bucket before uploading. Keep both **private** and do not add public read policies.
5. **Administrators.** Set `ADMIN_EMAILS=you@example.com` for bootstrap, sign in once, then remove it if you prefer to manage roles manually. On Supabase, `npm run db:admin -- you@example.com` promotes an existing profile, so the account must sign in first. Sign-in never grants admin from client input.
6. **Environment.** Set `NODE_ENV=production`, `APP_URL`, `CLIENT_ORIGIN`, Supabase keys and AI variables. The server refuses to start in production without Supabase Auth/Storage and a real `DATABASE_URL`.
7. **Build and run.**
   ```bash
   npm ci
   npm run build
   npm run start:server
   ```
   Serve `client/dist` from your static host/CDN and proxy `/api` to the API. Keep `SUPABASE_SERVICE_ROLE_KEY` and `AI_API_KEY` on the server only.

### Deploying on Vercel

`vercel.json` and `api/index.mjs` are included, so the client is served as static files and the Express API runs as one serverless function.

```bash
npx vercel link --project skylab
npx vercel env add DATABASE_URL production --sensitive   # repeat for the keys below
npx vercel deploy --prod
```

Set these environment variables for **Production**: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, `ADMIN_EMAILS`, `APP_NAME`, `APP_TIMEZONE`, `APP_URL`, `CLIENT_ORIGIN`, `NODE_ENV=production`, the payment variables and the AI variables. The client defaults to calling `/api` on the same origin, so `VITE_API_BASE_URL` is optional. Full walkthrough: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).


### Production checklist

- [ ] `NODE_ENV=production`
- [ ] Strong random `DEV_AUTH_SECRET` (even when Supabase Auth is on, it signs local file tokens)
- [ ] `ADMIN_EMAILS` empty or tightly controlled after bootstrap
- [ ] Supabase RLS policies applied (`npm run db:migrate`)
- [ ] Storage bucket private; signed URLs only
- [ ] HTTPS everywhere; correct `CLIENT_ORIGIN`
- [ ] AI key present only server-side
- [ ] `npm test`, `npm run typecheck`, `npm run build` pass

---

## 7. Booking and report workflows

### Booking statuses

```
pending_review → approved → collector_assigned → sample_collected
              → received_at_lab → processing → report_ready → completed
       ↘ rejected                    ↘ cancelled
```

- Creation always starts at `pending_review`.
- Rejection is only valid from `pending_review`.
- A booking cannot reach `report_ready` without a published report.
- Cancellation is allowed by staff before completion; patients can cancel before a collector is assigned when the setting is enabled.
- Every transition writes a history row, a patient notification where appropriate, and an audit record.

### Report statuses

```
uploaded → processing_review → ai_review_pending → awaiting_admin_publication → published
                                                                         ↘ superseded (new version published)
```

- Reports are versioned per booking (`v1`, `v2`, …).
- Published versions are immutable. Corrections require uploading a new version.
- Publishing supersedes the previous published version, sets the booking to `report_ready`, and notifies the patient.
- Only `published` reports are visible to the patient.

### Payment statuses

```
unpaid → initiated → pending_verification → paid
                  ↘ failed        ↘ rejected → initiated (retry)
paid → refund_pending → refunded
```

- Payment status is separate from booking and report status: paying never publishes a report or skips admin approval.
- The payable amount is recomputed on the server from immutable `booking_tests` price snapshots plus the configured home collection fee. Zero-priced or missing tests are rejected rather than guessed.
- Manual submissions store the transaction ID and optional receipt as evidence and move to `pending_verification`. Only an administrator can verify or reject with a reason.
- The official gateway path is provider-verified: callbacks are checked with HMAC-SHA256 over the raw body, amount/currency are validated, and duplicate events are ignored via the gateway event ledger. A browser redirect is never trusted.
- Cancelling or rejecting a paid booking moves the payment to `refund_pending`. It becomes `refunded` only when an administrator records a real confirmation reference.

---

## 8. Testing

```bash
npm test                 # server API suite + client unit suite
npm run test:server      # fresh in-memory PGlite + Supertest
npm run test:client      # Vitest + Testing Library
npx playwright install chromium   # once, to download the E2E browser
npm run test:e2e         # Playwright (dev servers start automatically)
```

The API suite covers:

- dev sign-in, role resolution and anonymous 401s;
- public catalogue and availability;
- booking validation, creation, ownership privacy and admin-only routes;
- transactional slot capacity;
- approval/collector assignment and illegal transitions;
- report upload content sniffing, duplicate drafts and structured flags;
- AI graceful degradation (`AI_NOT_CONFIGURED` → 503);
- manual explanation approval, publication, signed download and file bytes;
- cross-patient report privacy and version supersession;
- patient/admin analytics and audit records;
- Easypaisa config and manual instructions, server-side pricing, single initiation per booking;
- payment privacy across patients, admin-only verification routes, duplicate transaction references;
- pending-verification evidence, verify-once audit, payment-required approval gate;
- private receipt signed URLs and content-type checks;
- cancel-paid → refund pending → refunded, and unsigned gateway callbacks rejected when unconfigured.

`npm run test:e2e` starts both dev servers automatically (or reuses running ones) and checks the landing page, patient login/dashboard and admin login/dashboard.

---

## 9. Documentation

- [Database ERD](docs/ERD.md)
- [API reference](docs/API.md)
- [Security and privacy](docs/SECURITY.md)
- [Easypaisa payments](docs/PAYMENTS.md)
- [Connect to Supabase](docs/SUPABASE_SETUP.md)
- [Publish to GitHub](docs/GITHUB.md)

---

## 10. Scope and limitations

This is an FYP demonstration system, not a certified medical device.

- **Easypaisa payments are verified, not auto-approved.** Manual transfers require staff review; the optional merchant gateway requires real credentials and official provider documentation. Refunds are only recorded once a confirmation reference exists.
- **No email/SMS delivery.** In-app notifications are real database records; external messaging is out of scope.
- **AI output is informational**, validated, draft-only and always requires human approval. It is never a diagnosis.
- Local development mode uses an embedded database and local file storage for zero-config evaluation; Supabase is the production path.
- Reference ranges are entered per test and can vary by laboratory, method, age and sex. The UI repeats this limitation.
- Demo data is synthetic. Do not use the demo seed in a real clinical deployment.
