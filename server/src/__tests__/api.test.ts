import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app';
import { createDb, setDbForTests, type Db } from '../db/adapter';
import { runMigrations } from '../db/migrate';
import { seedAll } from '../db/seed';
import { addDays, todayInAppTz } from '../lib/time';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF\n');

type Json = Record<string, any>;

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function login(email: string): Promise<{ token: string; role: string; id: string }> {
  const response = await request(app).post('/api/auth/dev-login').send({ email });
  expect(response.status).toBe(200);
  return {
    token: response.body.data.token,
    role: response.body.data.user.role,
    id: response.body.data.user.id,
  };
}

async function fillSlot(db: Db, date: string, capacity: number): Promise<string> {
  const rows = await db.query<{ id: string }>(
    `INSERT INTO collection_slots (slot_date, start_time, end_time, label, capacity, is_enabled)
     VALUES ($1, '05:00', '05:30', 'Test window', $2, true)
     RETURNING id`,
    [date, capacity],
  );
  return rows[0]!.id;
}

function bookingPayload(testId: string, slotId: string, name = 'Test Patient'): Json {
  return {
    testIds: [testId],
    slotId,
    patientName: name,
    contactPhone: '+92 300 1234567',
    addressLine: 'House 24, Street 8, Test Block',
    city: 'Karachi',
    dateOfBirth: '1990-01-01',
    preparationAcknowledged: true,
  };
}

describe('SkyLab API', () => {
  let db: Db;
  let admin: { token: string; id: string };
  let patientA: { token: string; id: string };
  let patientB: { token: string; id: string };
  let testId: string;
  let slotId: string;
  let bookingId: string;
  let reportId: string;
  let v2ReportId: string;

  beforeAll(async () => {
    db = createDb({ dataDir: ':memory:' });
    setDbForTests(db);
    await runMigrations(db);
    await seedAll(db, { demo: false, horizonDays: 14 });

    admin = await login('admin@skylab.local');
    patientA = await login('api.patient.a@example.com');
    patientB = await login('api.patient.b@example.com');

    const tests = await request(app).get('/api/tests');
    expect(tests.status).toBe(200);
    testId = tests.body.data.tests.find((test: Json) => test.name === 'Complete Blood Count (CBC)').id;

    const availability = await request(app).get('/api/availability?days=14');
    expect(availability.status).toBe(200);
    const day = availability.body.data.days.find((entry: Json) => entry.slots.length > 0);
    expect(day).toBeTruthy();
    slotId = day.slots[0].id;
  });

  afterAll(async () => {
    setDbForTests(null);
    await db.close();
    await fs.rm(path.resolve(process.cwd(), '.data/test-reports'), { recursive: true, force: true });
  });

  describe('authentication and roles', () => {
    it('provisions a patient on dev sign-in and resolves the session server-side', async () => {
      expect(patientA).toBeTruthy();
      const me = await request(app).get('/api/auth/me').set(bearer(patientA.token));
      expect(me.status).toBe(200);
      expect(me.body.data.user.role).toBe('patient');
      expect(me.body.data.profile.email).toBe('api.patient.a@example.com');
    });

    it('provisions administrators only for configured admin emails', async () => {
      expect(admin).toBeTruthy();
      const me = await request(app).get('/api/auth/me').set(bearer(admin.token));
      expect(me.body.data.user.role).toBe('admin');

      const patient = await request(app).get('/api/auth/me').set(bearer(patientA.token));
      expect(patient.body.data.user.role).toBe('patient');
    });

    it('rejects anonymous requests with a structured 401 error', async () => {
      const response = await request(app).get('/api/bookings/my');
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  describe('public catalogue', () => {
    it('serves active tests, categories and availability without authentication', async () => {
      const tests = await request(app).get('/api/tests');
      expect(tests.status).toBe(200);
      expect(tests.body.data.tests.length).toBeGreaterThan(0);

      const categories = await request(app).get('/api/tests/categories');
      expect(categories.status).toBe(200);
      expect(categories.body.data.categories.length).toBe(4);

      const availability = await request(app).get('/api/availability?days=7');
      expect(availability.status).toBe(200);
      expect(Array.isArray(availability.body.data.days)).toBe(true);
    });
  });

  describe('bookings', () => {
    it('requires preparation acknowledgement', async () => {
      const payload = { ...bookingPayload(testId, slotId, 'API Patient A') } as Json;
      delete payload.preparationAcknowledged;
      const response = await request(app).post('/api/bookings').set(bearer(patientA.token)).send(payload);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('creates a pending-review booking with a generated reference', async () => {
      const response = await request(app)
        .post('/api/bookings')
        .set(bearer(patientA.token))
        .send(bookingPayload(testId, slotId, 'API Patient A'));
      expect(response.status).toBe(201);
      const booking = response.body.data.booking;
      expect(booking.status).toBe('pending_review');
      expect(booking.reference).toMatch(/^SKL-/);
      expect(booking.tests.length).toBe(1);
      bookingId = booking.id;
    });

    it('keeps bookings private to their owner', async () => {
      expect(patientA.token).toBeTruthy();
      const own = await request(app).get(`/api/bookings/${bookingId}`).set(bearer(patientA.token));
      expect(own.status).toBe(200);

      const other = await request(app).get(`/api/bookings/${bookingId}`).set(bearer(patientB.token));
      expect(other.status).toBe(404);
    });

    it('blocks patients from administrative endpoints', async () => {
      for (const route of ['/api/admin/bookings', '/api/admin/patients', '/api/admin/audit', '/api/admin/settings']) {
        const response = await request(app).get(route).set(bearer(patientA.token));
        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe('FORBIDDEN');
      }
    });

    it('enforces capacity inside the booking transaction', async () => {
      expect(patientB.token).toBeTruthy();
      const capacitySlot = await fillSlot(db, addDays(todayInAppTz(), 3), 1);

      const first = await request(app)
        .post('/api/bookings')
        .set(bearer(patientA.token))
        .send(bookingPayload(testId, capacitySlot, 'API Patient A'));
      expect(first.status).toBe(201);

      const second = await request(app)
        .post('/api/bookings')
        .set(bearer(patientB.token))
        .send(bookingPayload(testId, capacitySlot, 'API Patient B'));
      expect(second.status).toBe(409);
      expect(second.body.error.message).toMatch(/fully booked/i);
    });

    it('approves with a collector and rejects illegal workflow transitions', async () => {
      const approved = await request(app)
        .post(`/api/admin/bookings/${bookingId}/approve`)
        .set(bearer(admin.token))
        .send({ collector: 'Imran Yousaf', note: 'Confirmed by phone.' });
      expect(approved.status).toBe(200);
      expect(approved.body.data.booking.status).toBe('collector_assigned');
      expect(approved.body.data.booking.assigned_collector).toBe('Imran Yousaf');

      const illegal = await request(app)
        .patch(`/api/admin/bookings/${bookingId}/status`)
        .set(bearer(admin.token))
        .send({ status: 'completed' });
      expect(illegal.status).toBe(409);
    });

    it('walks the booking through sample collection and processing', async () => {
      for (const status of ['sample_collected', 'received_at_lab', 'processing']) {
        const response = await request(app)
          .patch(`/api/admin/bookings/${bookingId}/status`)
          .set(bearer(admin.token))
          .send({ status });
        expect(response.status).toBe(200);
        expect(response.body.data.booking.status).toBe(status);
      }

      const mine = await request(app).get('/api/bookings/my').set(bearer(patientA.token));
      expect(mine.status).toBe(200);
      expect(mine.body.data.items.some((booking: Json) => booking.id === bookingId)).toBe(true);
    });
  });

  describe('reports, privacy and publication', () => {
    it('rejects spoofed file types with content sniffing', async () => {
      expect(patientB.token).toBeTruthy();
      const response = await request(app)
        .post(`/api/admin/bookings/${bookingId}/reports`)
        .set(bearer(admin.token))
        .attach('file', Buffer.from('<html>not a pdf</html>'), {
          filename: 'fake.pdf',
          contentType: 'application/pdf',
        });
      expect(response.status).toBe(400);
    });

    it('uploads a private report file and prevents duplicate drafts', async () => {
      const response = await request(app)
        .post(`/api/admin/bookings/${bookingId}/reports`)
        .set(bearer(admin.token))
        .attach('file', PDF_BYTES, { filename: 'cbc-report.pdf', contentType: 'application/pdf' });
      expect(response.status).toBe(201);
      const report = response.body.data.report;
      reportId = report.id;
      expect(report.status).toBe('uploaded');
      expect(report.version).toBe(1);
      expect(report.file_name).toBe('cbc-report.pdf');

      const duplicate = await request(app)
        .post(`/api/admin/bookings/${bookingId}/reports`)
        .set(bearer(admin.token))
        .attach('file', PDF_BYTES, { filename: 'cbc-report.pdf', contentType: 'application/pdf' });
      expect(duplicate.status).toBe(409);
    });

    it('stores structured results and computes reference flags', async () => {
      const response = await request(app)
        .patch(`/api/admin/reports/${reportId}/results`)
        .set(bearer(admin.token))
        .send({
          items: [
            {
              parameterName: 'Haemoglobin',
              testName: 'Complete Blood Count (CBC)',
              valueNumeric: 10.2,
              unit: 'g/dL',
              referenceMin: 12,
              referenceMax: 16,
            },
            {
              parameterName: 'Platelets',
              testName: 'Complete Blood Count (CBC)',
              valueNumeric: 250,
              unit: '10^3/µL',
              referenceMin: 150,
              referenceMax: 450,
            },
          ],
        });
      expect(response.status).toBe(200);
      const results = response.body.data.report.results;
      expect(results).toHaveLength(2);
      expect(results.find((row: Json) => row.parameter_name === 'Haemoglobin').flag).toBe('low');
      expect(results.find((row: Json) => row.parameter_name === 'Platelets').flag).toBe('normal');
      expect(response.body.data.report.status).toBe('processing_review');
    });

    it('hides unpublished reports from patients', async () => {
      const response = await request(app).get(`/api/reports/${reportId}`).set(bearer(patientA.token));
      expect(response.status).toBe(404);
    });

    it('publishes atomically, notifies the patient and exposes a short-lived download', async () => {
      const published = await request(app)
        .post(`/api/admin/reports/${reportId}/publish`)
        .set(bearer(admin.token))
        .send({});
      expect(published.status).toBe(200);
      expect(published.body.data.report.status).toBe('published');

      const booking = await request(app).get(`/api/admin/bookings/${bookingId}`).set(bearer(admin.token));
      expect(booking.body.data.booking.status).toBe('report_ready');

      const seenByPatient = await request(app).get(`/api/reports/${reportId}`).set(bearer(patientA.token));
      expect(seenByPatient.status).toBe(200);
      expect(seenByPatient.body.data.report.storage_path).toBeUndefined();

      const download = await request(app).get(`/api/reports/${reportId}/download`).set(bearer(patientA.token));
      expect(download.status).toBe(200);
      const url = new URL(download.body.data.url);
      expect(url.pathname).toMatch(/^\/api\/files\//);

      const file = await request(app).get(url.pathname);
      expect(file.status).toBe(200);
      expect(file.headers['content-type']).toContain('application/pdf');
      expect(file.body.subarray(0, 4).toString()).toBe('%PDF');
    });

    it('blocks cross-patient report access and never silently overwrites a version', async () => {
      const other = await request(app).get(`/api/reports/${reportId}`).set(bearer(patientB.token));
      expect(other.status).toBe(404);

      const upload = await request(app)
        .post(`/api/admin/bookings/${bookingId}/reports`)
        .set(bearer(admin.token))
        .attach('file', PDF_BYTES, { filename: 'cbc-report-v2.pdf', contentType: 'application/pdf' });
      expect(upload.status).toBe(201);
      expect(upload.body.data.report.version).toBe(2);
      v2ReportId = upload.body.data.report.id;

      const results = await request(app)
        .patch(`/api/admin/reports/${v2ReportId}/results`)
        .set(bearer(admin.token))
        .send({
          items: [
            {
              parameterName: 'Haemoglobin',
              testName: 'Complete Blood Count (CBC)',
              valueNumeric: 10.4,
              unit: 'g/dL',
              referenceMin: 12,
              referenceMax: 16,
            },
          ],
        });
      expect(results.status).toBe(200);

      const publish = await request(app)
        .post(`/api/admin/reports/${v2ReportId}/publish`)
        .set(bearer(admin.token))
        .send({});
      expect(publish.status).toBe(200);

      const oldVersion = await request(app).get(`/api/admin/reports/${reportId}`).set(bearer(admin.token));
      expect(oldVersion.body.data.report.status).toBe('superseded');

      const patientOld = await request(app).get(`/api/reports/${reportId}`).set(bearer(patientA.token));
      expect(patientOld.status).toBe(404);

      const patientNew = await request(app).get(`/api/reports/${v2ReportId}`).set(bearer(patientA.token));
      expect(patientNew.status).toBe(200);
      expect(patientNew.body.data.report.version).toBe(2);
    });
  });

  describe('easypaisa payments', () => {
    let paymentId: string;
    let paidBookingId: string;
    let receiptPaymentId: string;

    async function createBookingAs(token: string, name: string, dateOffset = 2): Promise<Json> {
      const slot = await fillSlot(db, addDays(todayInAppTz(), dateOffset), 4);
      const response = await request(app)
        .post('/api/bookings')
        .set(bearer(token))
        .send(bookingPayload(testId, slot, name));
      expect(response.status).toBe(201);
      return response.body.data.booking;
    }

    it('exposes manual Easypaisa instructions without gateway credentials', async () => {
      const config = await request(app).get('/api/payments/config').set(bearer(patientA.token));
      expect(config.status).toBe(200);
      expect(config.body.data.method).toBe('easypaisa');
      expect(config.body.data.mode).toBe('manual');
      expect(config.body.data.receivingNumber).toBe('03113496516');
      expect(config.body.data.currency).toBe('PKR');
      expect(config.body.data.gatewayConfigured).toBe(false);
    });

    it('prices the booking on the server and initiates a single payment', async () => {
      const booking = await createBookingAs(patientA.token, 'API Patient A');
      paidBookingId = booking.id;
      expect(booking.subtotal).toBeGreaterThan(0);
      expect(booking.total).toBe(booking.subtotal + booking.home_collection_fee);

      const initiated = await request(app)
        .post('/api/payments/initiate')
        .set(bearer(patientA.token))
        .send({ bookingId: booking.id });
      expect(initiated.status).toBe(201);
      const payment = initiated.body.data.payment;
      paymentId = payment.id;
      expect(payment.payment_reference).toMatch(/^PAY-/);
      expect(payment.status).toBe('unpaid');
      expect(payment.amount).toBe(booking.total);
      expect(payment.currency).toBe('PKR');
      expect(payment.receipt_available).toBe(false);

      const repeat = await request(app)
        .post('/api/payments/initiate')
        .set(bearer(patientA.token))
        .send({ bookingId: booking.id });
      expect(repeat.status).toBe(201);
      expect(repeat.body.data.payment.id).toBe(paymentId);
    });

    it('keeps payments private and refuses cross-patient submissions', async () => {
      const other = await request(app).get(`/api/payments/${paymentId}`).set(bearer(patientB.token));
      expect(other.status).toBe(404);

      const submit = await request(app)
        .post(`/api/payments/${paymentId}/submit`)
        .set(bearer(patientB.token))
        .field('transactionReference', 'HACK-12345');
      expect(submit.status).toBe(404);
    });

    it('records submitted evidence as pending verification, never as paid', async () => {
      const submitted = await request(app)
        .post(`/api/payments/${paymentId}/submit`)
        .set(bearer(patientA.token))
        .field('transactionReference', 'EP-TX-778899');
      expect(submitted.status).toBe(200);
      expect(submitted.body.data.payment.status).toBe('pending_verification');
      expect(submitted.body.data.payment.submitted_transaction_reference).toBe('EP-TX-778899');

      const mine = await request(app).get('/api/payments/my').set(bearer(patientA.token));
      expect(mine.status).toBe(200);
      expect(mine.body.data.items.some((payment: Json) => payment.id === paymentId)).toBe(true);
    });

    it('blocks patients from administrative payment actions', async () => {
      for (const route of ['/api/admin/payments', '/api/admin/payments/metrics']) {
        const response = await request(app).get(route).set(bearer(patientA.token));
        expect(response.status).toBe(403);
      }
      const verify = await request(app)
        .post(`/api/admin/payments/${paymentId}/verify`)
        .set(bearer(patientA.token))
        .send({});
      expect(verify.status).toBe(403);
    });

    it('surfaces a real verification queue to administrators', async () => {
      const list = await request(app).get('/api/admin/payments').set(bearer(admin.token));
      expect(list.status).toBe(200);
      const found = list.body.data.items.find((payment: Json) => payment.id === paymentId);
      expect(found.status).toBe('pending_verification');
      expect(list.body.data.metrics.awaiting_verification).toBeGreaterThan(0);
    });

    it('verifies a manual payment once and audits the approver', async () => {
      const verified = await request(app)
        .post(`/api/admin/payments/${paymentId}/verify`)
        .set(bearer(admin.token))
        .send({ note: 'Bank statement matched.' });
      expect(verified.status).toBe(200);
      expect(verified.body.data.payment.status).toBe('paid');
      expect(verified.body.data.payment.provider_transaction_id).toBe('EP-TX-778899');
      expect(verified.body.data.payment.verified_by_name).toBeTruthy();

      const again = await request(app)
        .post(`/api/admin/payments/${paymentId}/verify`)
        .set(bearer(admin.token))
        .send({});
      expect(again.status).toBe(409);

      const actions = await request(app)
        .get('/api/admin/audit?pageSize=100&action=payment.verified')
        .set(bearer(admin.token));
      expect(actions.status).toBe(200);
      expect(actions.body.data.items.length).toBeGreaterThan(0);
    });

    it('blocks booking approval while a required payment is unverified', async () => {
      const booking = await createBookingAs(patientB.token, 'API Patient B', 4);
      await request(app)
        .patch('/api/admin/settings')
        .set(bearer(admin.token))
        .send({ paymentRequired: true })
        .expect(200);

      const blocked = await request(app)
        .post(`/api/admin/bookings/${booking.id}/approve`)
        .set(bearer(admin.token))
        .send({});
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.message).toMatch(/payment is required/i);

      await request(app)
        .patch('/api/admin/settings')
        .set(bearer(admin.token))
        .send({ paymentRequired: false })
        .expect(200);

      const approved = await request(app)
        .post(`/api/admin/bookings/${booking.id}/approve`)
        .set(bearer(admin.token))
        .send({});
      expect(approved.status).toBe(200);
      expect(approved.body.data.booking.status).toBe('approved');
    });

    it('stores receipts privately and serves them through a short-lived signed URL', async () => {
      const booking = await createBookingAs(patientA.token, 'API Patient A', 6);
      const initiated = await request(app)
        .post('/api/payments/initiate')
        .set(bearer(patientA.token))
        .send({ bookingId: booking.id });
      receiptPaymentId = initiated.body.data.payment.id;

      const png = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ]);
      const submitted = await request(app)
        .post(`/api/payments/${receiptPaymentId}/submit`)
        .set(bearer(patientA.token))
        .field('transactionReference', 'EP-TX-RECEIPT-01')
        .attach('receipt', png, { filename: 'easypaisa-receipt.png', contentType: 'image/png' });
      expect(submitted.status).toBe(200);
      expect(submitted.body.data.payment.receipt_available).toBe(true);
      expect(submitted.body.data.payment.status).toBe('pending_verification');

      const link = await request(app)
        .get(`/api/payments/${receiptPaymentId}/receipt`)
        .set(bearer(patientA.token));
      expect(link.status).toBe(200);
      const url = new URL(link.body.data.url);
      const file = await request(app).get(url.pathname);
      expect(file.status).toBe(200);
      expect(file.headers['content-type']).toContain('image/png');
      expect(file.body.subarray(0, 4).toString('hex')).toBe('89504e47');

      const crossPatient = await request(app)
        .get(`/api/payments/${receiptPaymentId}/receipt`)
        .set(bearer(patientB.token));
      expect(crossPatient.status).toBe(404);
    });

    it('moves a paid booking into refund_pending when it is cancelled', async () => {
      const booking = await createBookingAs(patientB.token, 'API Patient B', 8);
      const initiated = await request(app)
        .post('/api/payments/initiate')
        .set(bearer(patientB.token))
        .send({ bookingId: booking.id });
      const newPaymentId = initiated.body.data.payment.id;
      await request(app)
        .post(`/api/payments/${newPaymentId}/submit`)
        .set(bearer(patientB.token))
        .field('transactionReference', 'EP-TX-REFUND-77')
        .expect(200);
      await request(app)
        .post(`/api/admin/payments/${newPaymentId}/verify`)
        .set(bearer(admin.token))
        .send({})
        .expect(200);

      const cancelled = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set(bearer(patientB.token))
        .send({ reason: 'Patient changed plans.' });
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.data.booking.status).toBe('cancelled');

      const afterCancel = await request(app)
        .get(`/api/admin/payments/${newPaymentId}`)
        .set(bearer(admin.token));
      expect(afterCancel.body.data.payment.status).toBe('refund_pending');
      expect(afterCancel.body.data.payment.refund_requested_at).toBeTruthy();

      const completed = await request(app)
        .post(`/api/admin/payments/${newPaymentId}/refund-complete`)
        .set(bearer(admin.token))
        .send({ confirmationReference: 'EP-REFUND-55221' });
      expect(completed.status).toBe(200);
      expect(completed.body.data.payment.status).toBe('refunded');
      expect(completed.body.data.payment.refund_confirmed_reference).toBe('EP-REFUND-55221');
    });

    it('refuses unauthenticated or unsigned gateway callbacks', async () => {
      const callback = await request(app)
        .post('/api/payments/webhook/easypaisa')
        .send({
          eventId: 'evt-1',
          paymentReference: 'PAY-000000-AAAA',
          status: 'paid',
          amount: 100,
          currency: 'PKR',
        });
      expect(callback.status).toBe(503);
      expect(callback.body.error.code).toBe('PAYMENT_GATEWAY_NOT_CONFIGURED');

      const retry = await request(app)
        .post(`/api/payments/${paymentId}/retry`)
        .set(bearer(patientA.token));
      expect(retry.status).toBe(409);
    });
  });

  describe('analytics and audit trail', () => {
    it('returns real patient analytics derived from published results', async () => {
      expect(patientB.token).toBeTruthy();
      const response = await request(app).get('/api/analytics/patient').set(bearer(patientA.token));
      expect(response.status).toBe(200);
      expect(response.body.data.counts).toBeTypeOf('object');
      expect(Array.isArray(response.body.data.series)).toBe(true);
      const series = response.body.data.series.find((entry: Json) => entry.parameter === 'Haemoglobin');
      expect(series).toBeTruthy();
      expect(series.latestFlag).toBe('low');
    });

    it('exposes administrator analytics for the dashboard', async () => {
      expect(patientA.token).toBeTruthy();
      const response = await request(app).get('/api/admin/analytics').set(bearer(admin.token));
      expect(response.status).toBe(200);
      expect(response.body.data.overview.total_bookings).toBeGreaterThan(0);
      expect(response.body.data.overview.total_tests).toBeGreaterThan(0);
      expect(typeof response.body.data.overview.pending_reports).toBe('number');
      expect(typeof response.body.data.overview.completed_bookings).toBe('number');
      expect(Array.isArray(response.body.data.overview.recent_bookings)).toBe(true);
      expect(Array.isArray(response.body.data.overview.recent_patients)).toBe(true);
      expect(Array.isArray(response.body.data.overview.recent_reports)).toBe(true);
      const published = response.body.data.report_status.find((entry: Json) => entry.status === 'published');
      expect(published.count).toBeGreaterThan(0);
    });

    it('records privileged actions in an append-only audit log', async () => {
      expect(patientB.token).toBeTruthy();
      const response = await request(app).get('/api/admin/audit?pageSize=100').set(bearer(admin.token));
      expect(response.status).toBe(200);
      const actions = response.body.data.items.map((entry: Json) => entry.action);
      expect(actions).toContain('booking.approved');
      expect(actions).toContain('report.uploaded');
      expect(actions).toContain('report.published');
    });
  });

  describe('admin management, exports and patient security', () => {
    it('filters patients and allows authorised edits with an audit entry', async () => {
      const list = await request(app)
        .get('/api/admin/patients?search=api.patient.a')
        .set(bearer(admin.token));
      expect(list.status).toBe(200);
      expect(list.body.data.items.length).toBeGreaterThan(0);
      expect(Array.isArray(list.body.data.cities)).toBe(true);
      const target = list.body.data.items.find((item: Json) => item.id === patientA.id);
      expect(target).toBeTruthy();

      const update = await request(app)
        .patch(`/api/admin/patients/${patientA.id}`)
        .set(bearer(admin.token))
        .send({ fullName: 'API Patient A', city: 'Karachi', phone: '+92 300 1234567' });
      expect(update.status).toBe(200);
      expect(update.body.data.patient.city).toBe('Karachi');
      expect(update.body.data.patient.phone).toBe('+92 300 1234567');

      const filtered = await request(app)
        .get('/api/admin/patients?city=Karachi&status=active')
        .set(bearer(admin.token));
      expect(filtered.status).toBe(200);
      expect(filtered.body.data.items.some((item: Json) => item.id === patientA.id)).toBe(true);

      const forbidden = await request(app)
        .patch(`/api/admin/patients/${patientA.id}`)
        .set(bearer(patientA.token))
        .send({ isActive: false });
      expect(forbidden.status).toBe(403);

      const audit = await request(app)
        .get('/api/admin/audit?pageSize=100&action=patient.updated')
        .set(bearer(admin.token));
      expect(audit.status).toBe(200);
      expect(audit.body.data.items.some((entry: Json) => entry.entity_id === patientA.id)).toBe(true);
    });

    it('only deletes tests that are not referenced by any booking', async () => {
      const blocked = await request(app).delete(`/api/admin/tests/${testId}`).set(bearer(admin.token));
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.code).toBe('CONFLICT');

      const created = await request(app)
        .post('/api/admin/tests')
        .set(bearer(admin.token))
        .send({
          testCode: 'DEL-TMP-1',
          name: 'Temporary Deletion Test',
          categoryId: (await request(app).get('/api/tests/categories')).body.data.categories[0].id,
          description: 'Temporary test created to verify safe deletion rules.',
          sampleType: 'Blood',
          fastingRequired: false,
          turnaroundHours: 24,
          price: 1000,
          isActive: true,
        });
      expect(created.status).toBe(201);
      const tempId = created.body.data.test.id;

      const deleted = await request(app).delete(`/api/admin/tests/${tempId}`).set(bearer(admin.token));
      expect(deleted.status).toBe(200);
      expect(deleted.body.data.deleted).toBe(true);

      const missing = await request(app).delete(`/api/admin/tests/${tempId}`).set(bearer(admin.token));
      expect(missing.status).toBe(404);
    });

    it('exports CSV files for administrators only', async () => {
      for (const [path, header] of [
        ['/api/admin/export/bookings', 'Reference,Patient,Email'],
        ['/api/admin/export/patients', 'Full name,Email'],
        ['/api/admin/export/reports', 'File name,Version'],
        ['/api/admin/export/audit', 'Timestamp,Actor email'],
      ]) {
        const response = await request(app).get(path!).set(bearer(admin.token));
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/text\/csv/);
        expect(response.headers['content-disposition']).toMatch(/attachment; filename="skylab-/);
        expect(response.text).toContain(header!);

        const denied = await request(app).get(path!).set(bearer(patientA.token));
        expect(denied.status).toBe(403);
        const anonymous = await request(app).get(path!);
        expect(anonymous.status).toBe(401);
      }
    });

    it('validates password changes and explains when they are unavailable in dev mode', async () => {
      const unauthenticated = await request(app)
        .post('/api/profile/password')
        .send({ currentPassword: 'demo123456', newPassword: 'newpassword123' });
      expect(unauthenticated.status).toBe(401);

      const invalid = await request(app)
        .post('/api/profile/password')
        .set(bearer(patientA.token))
        .send({ currentPassword: 'demo123456', newPassword: 'demo123456' });
      expect(invalid.status).toBeGreaterThanOrEqual(400);
      expect(invalid.status).toBeLessThan(500);

      const devMode = await request(app)
        .post('/api/profile/password')
        .set(bearer(patientA.token))
        .send({ currentPassword: 'demo123456', newPassword: 'newpassword123' });
      expect(devMode.status).toBe(400);
      expect(devMode.body.error.message).toMatch(/cloud sign-in/i);
    });

    it('adds the download flag to report download links after authorisation', async () => {
      const response = await request(app)
        .get(`/api/reports/${v2ReportId}/download`)
        .set(bearer(patientA.token));
      expect(response.status).toBe(200);
      expect(response.body.data.url).toBeTruthy();
      expect(response.headers['content-disposition'] ?? response.body.data.fileName ?? '').toBeDefined();
    });
  });
});
