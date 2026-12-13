# Easypaisa Payments

SkyLab supports two clearly separated Easypaisa paths:

1. **Manual wallet transfer (default, always available).** The patient transfers the server-calculated PKR amount to the laboratory's Easypaisa number and submits the transaction ID (plus an optional receipt screenshot). An administrator verifies it.
2. **Official merchant gateway (optional).** Only enabled when real merchant credentials and the provider's official integration documents are supplied. SkyLab does not invent endpoints, fields or credentials.

In both paths the browser is never the source of truth. The server computes the amount, stores the payment record, verifies proof/callbacks and audits every decision.

---

## 1. Receiving number

The receiving number defaults to **`03113496516`** and is configured in one place:

- `EASYPAISA_RECEIVING_NUMBER` in `.env`, or
- **Admin → Settings → Easypaisa & payments**.

The value is returned by `GET /api/payments/config` and rendered once on the payment page with a copy button. It is never hardcoded in UI components. The account title (`EASYPAISA_ACCOUNT_TITLE`) works the same way.

---

## 2. Payment statuses

Payment status is independent of booking and report status.

| Status | Meaning |
| --- | --- |
| `unpaid` | A payment record exists but nothing has been submitted yet. |
| `initiated` | A gateway checkout was started, or a manual payment is ready for evidence. |
| `pending_verification` | Manual evidence was submitted; staff review is required. |
| `paid` | Verified by staff (manual) or confirmed by a signed provider callback (gateway). |
| `failed` | The payment did not complete; the patient may retry. |
| `rejected` | Staff could not verify the evidence. The patient may correct and re-submit. |
| `refund_pending` | A refund was requested after the booking closed. Money has **not** been confirmed returned. |
| `refunded` | An administrator recorded a real Easypaisa refund confirmation reference. |

A paid payment **never** publishes a report, bypasses admin approval or changes report visibility.

### Booking interaction

- With `PAYMENT_REQUIRED=true` (or the admin setting), `approveBooking` returns `409` unless the latest payment is `paid`. The default is `false` so legacy bookings continue to work.
- Cancelling a paid booking (patient cancel or admin reject/cancel) moves its payment to `refund_pending`.
- `refund_pending → refunded` requires `POST /api/admin/payments/:id/refund-complete` with a confirmation reference. SkyLab never claims a refund was issued without that record.

---

## 3. Server-authoritative pricing

`payableTotal()` recomputes the amount on the server:

```
total = SUM(booking_tests.price) + configured home collection fee
```

- `booking_tests.price` is an immutable snapshot taken at booking creation.
- The fee comes from the current admin setting/environment.
- A booking with no tests, missing test prices or a non-positive total is rejected with `400` instead of guessing.
- The calculated amount is stored on `payments.amount`; the browser cannot override it.
- `POST /api/payments/initiate` is idempotent per booking: calling it again returns the existing open payment instead of creating a duplicate.

---

## 4. Patient flow (manual mode)

1. Patient books a collection. The booking detail shows the server-calculated subtotal, home collection fee and total.
2. Patient opens the payment page (or clicks **Pay with Easypaisa**).
3. The page shows:
   - exact amount,
   - receiving number (copy button) and account title,
   - booking reference (copy button),
   - step-by-step transfer instructions,
   - transaction-ID field and optional receipt upload,
   - a clear warning that submitting evidence does not mark the payment paid.
4. `POST /api/payments/:id/submit` stores the evidence privately and sets `pending_verification`.
5. The page polls the real status while under review and refreshes after an admin decision. Rejected/failed payments can be retried via `POST /api/payments/:id/retry`.

---

## 5. Administrator flow

Admin routes live under `/api/admin/payments` and require the `admin` role.

- **Metrics** — real totals from the payment ledger (awaiting verification, verified collection, refunds pending, failed/rejected).
- **Table** — search by payment/booking/transaction/patient, filter by status and mode.
- **Detail** — full payment summary, patient/collection context, submitted evidence, private receipt link and event history.
- **Verify** — only for `pending_verification` manual payments. Verify once; repeated verification is rejected.
- **Reject** — requires a reason; the patient can correct and re-submit.
- **Refund** — `paid → refund_pending`, with a reason.
- **Refund complete** — `refund_pending → refunded`, requires an Easypaisa confirmation reference.
- **Gateway status retry** — re-checks the provider when the gateway is configured.

Every action writes a `payment_events` row and an `audit_logs` entry. Manual evidence cannot be approved from the browser.

---

## 6. Receipt privacy

- Receipts use a separate private bucket/prefix (`payment-receipts`), not the medical-report bucket.
- Upload size is limited by `MAX_PAYMENT_RECEIPT_MB` (default 5 MB).
- The server validates extension, declared MIME type **and** file magic bytes (PDF/PNG/JPEG).
- Files are stored under `payment-receipts/<patientId>/<paymentId>/<uuid>-<name>`.
- Patients can download only their own receipt; admins can download any receipt. Both go through short-lived signed links (`GET .../receipt`).
- Local mode keeps receipts in the private storage directory; Supabase mode uses the private object bucket and RLS.

---

## 7. Official gateway path

The gateway is **scaffolding plus a provider-adapter boundary**. It is only active when all of the following are true:

- `PAYMENT_MODE=gateway`,
- `EASYPAISA_CHECKOUT_URL` is set to the merchant-hosted checkout URL from the official docs,
- `EASYPAISA_WEBHOOK_SECRET` is set.

If these are missing, `GET /api/payments/config` reports `gatewayConfigured: false` and the effective mode falls back to `manual`. The admin UI disables gateway selection until the server says it is configured.

### Webhook contract

`POST /api/payments/webhook/easypaisa`

- Mounted with `express.raw` **before** JSON parsing, so signatures cover the exact bytes.
- Signature header: `x-easypaisa-signature` or `x-payment-signature`, HMAC-SHA256 hex over the raw body using `EASYPAISA_WEBHOOK_SECRET`.
- Payload:

```json
{
  "eventId": "provider-event-id",
  "paymentReference": "PAY-YYMMDD-XXXX",
  "status": "paid",
  "transactionId": "EP-...",
  "amount": 4500,
  "currency": "PKR",
  "reason": "optional"
}
```

- Rejected when the gateway is not configured (`503`), the signature is missing/invalid (`401`), the amount/currency does not match the stored payment, or the reference is unknown.
- Idempotent: `payment_gateway_events.provider_event_id` is unique, so duplicate callbacks are ignored.
- A browser success redirect is **never** trusted; only the signed server callback or an admin status check can mark a gateway payment paid.

Real merchant credentials (`EASYPAISA_MERCHANT_ID`, `STORE_ID`, `USERNAME`, `PASSWORD`, `API_BASE_URL`, `HASH_KEY`) are optional and only useful with the provider's official documentation. SkyLab does not publish a fake "live" integration.

---

## 8. Database

New additive tables (existing tables are never dropped):

- `payments` — one row per attempt, amount snapshot, status, evidence metadata, refund fields.
- `payment_events` — status transitions with actor, note and metadata.
- `payment_gateway_events` — provider event ledger for idempotency.

Key indexes:

- `payments_one_paid_per_booking` — at most one paid payment per booking.
- `payments_provider_tx_unique` — provider transaction IDs cannot be reused.
- `payments_submitted_tx_unique` — a submitted manual transaction reference cannot be reused.

RLS is enabled on the new tables: patients may select their own payments; admins may read all; writes go through the server. The receipt bucket is private.

---

## 9. Testing payment flows locally

1. Start the app with no payment credentials (defaults to manual mode).
2. Sign in as a patient, create a booking, open its detail page and click **Pay with Easypaisa**.
3. Confirm the amount is `tests + fee`, copy the receiving number and submit a transaction ID (a receipt image is optional).
4. Sign in as `admin@skylab.local`, open **Payments**, verify (or reject with a reason) and confirm the patient sees the new status.
5. Cancel a paid booking and confirm the payment shows `refund_pending`; record a refund confirmation to move it to `refunded`.
6. Run `npm run test -w server` for the automated payment suite (pricing, privacy, verification, refunds, signed receipts and unconfigured gateway callbacks).

> PGlite allows only one process to open `server/.data/pglite`. Stop the dev server before running CLI database commands.

---

## 10. Limitations

- The project ships a provider-adapter boundary, not a certified live Easypaisa integration. Enabling the gateway requires real merchant onboarding and the provider's official API documents.
- Manual verification depends on staff matching the transaction against the Easypaisa statement; SkyLab cannot confirm a wallet transfer on its own.
- Refunds are recorded, not executed by SkyLab. The confirmation reference must come from Easypaisa.
- Prices and the home collection fee are demonstration configuration, not a billing engine.
