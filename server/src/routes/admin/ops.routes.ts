import { Router } from 'express';
import { asyncHandler, ok } from '../../lib/http';
import { badRequest, notFound } from '../../lib/errors';
import { validate } from '../../middleware/validate';
import {
  adminUpdatePatientSchema,
  auditQuerySchema,
  patientQuerySchema,
} from '../../validators/admin';
import { bookingListQuerySchema } from '../../validators/bookings';
import { adminReportQuerySchema } from '../../validators/reports';
import { idParamSchema, pagination } from '../../validators/common';
import { updateSettingsSchema } from '../../validators/tests';
import { getDb } from '../../db/adapter';
import {
  findProfileById,
  getPatientOverview,
  listPatientCities,
  listPatients,
  updatePatientActive,
  updateProfileName,
  upsertPatientDetails,
} from '../../repositories/profile.repo';
import { listAuditLogs, writeAudit } from '../../repositories/audit.repo';
import { getSettings, saveSettings } from '../../repositories/settings.repo';
import { listBookings } from '../../repositories/bookings.repo';
import { listAdminReports } from '../../repositories/reports.repo';
import { getAdminAnalytics } from '../../services/analytics.service';
import { env } from '../../config/env';
import { sendCsv, toCsv } from '../../lib/csv';
import { todayInAppTz } from '../../lib/time';

export const adminOpsRouter = Router();

adminOpsRouter.get(
  '/analytics',
  asyncHandler(async (_req, res) => {
    ok(res, await getAdminAnalytics());
  }),
);

adminOpsRouter.get(
  '/patients',
  validate({ query: patientQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      city?: string;
      status?: 'active' | 'inactive';
      page: number;
      pageSize: number;
    };
    const { limit, offset } = pagination(query);
    const db = getDb();
    const [result, cities] = await Promise.all([
      listPatients(db, {
        search: query.search,
        city: query.city,
        status: query.status,
        limit,
        offset,
      }),
      listPatientCities(db),
    ]);
    ok(res, { ...result, cities, page: query.page, pageSize: query.pageSize });
  }),
);

adminOpsRouter.get(
  '/patients/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const patient = await getPatientOverview(getDb(), req.params.id);
    if (!patient) throw notFound('Patient not found.');
    ok(res, { patient });
  }),
);

adminOpsRouter.patch(
  '/patients/:id',
  validate({ params: idParamSchema, body: adminUpdatePatientSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const target = await findProfileById(db, req.params.id);
    if (!target || target.role !== 'patient') throw notFound('Patient not found.');

    const input = req.body as {
      fullName?: string;
      phone?: string;
      dateOfBirth?: string | null;
      addressLine?: string;
      city?: string;
      emergencyContact?: string;
      isActive?: boolean;
    };

    if (input.fullName !== undefined) {
      await updateProfileName(db, req.params.id, input.fullName);
    }
    if (input.isActive !== undefined) {
      await updatePatientActive(db, req.params.id, input.isActive);
    }
    const hasDetails = ['phone', 'dateOfBirth', 'addressLine', 'city', 'emergencyContact'].some(
      (key) => (input as Record<string, unknown>)[key] !== undefined,
    );
    if (hasDetails) {
      await upsertPatientDetails(db, req.params.id, {
        phone: input.phone,
        date_of_birth:
          input.dateOfBirth === undefined
            ? undefined
            : input.dateOfBirth === '' || input.dateOfBirth === null
              ? null
              : input.dateOfBirth,
        address_line: input.addressLine,
        city: input.city,
        emergency_contact: input.emergencyContact,
      });
    }

    await writeAudit(db, req.user!, 'patient.updated', 'profile', req.params.id, {
      fields: Object.keys(input),
    });
    const patient = await getPatientOverview(db, req.params.id);
    ok(res, { patient });
  }),
);

adminOpsRouter.get(
  '/audit',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      action?: string;
      entityType?: string;
      page: number;
      pageSize: number;
    };
    const { limit, offset } = pagination(query);
    const result = await listAuditLogs(getDb(), { ...query, limit, offset });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

adminOpsRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await getSettings(getDb());
    ok(res, { settings, gateway_configured: env.paymentGatewayConfigured });
  }),
);

adminOpsRouter.patch(
  '/settings',
  validate({ body: updateSettingsSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const current = await getSettings(db);
    const next = { ...current, ...req.body };
    if (next.paymentMode === 'gateway' && !env.paymentGatewayConfigured) {
      throw badRequest(
        'The Easypaisa gateway is not configured on this server. Add the merchant checkout URL and webhook secret, or keep the manual transfer mode.',
      );
    }
    if (next.slotWindows) {
      const keys = new Set<string>();
      const sorted = [...next.slotWindows].sort((a, b) => a.start.localeCompare(b.start));
      for (let index = 0; index < sorted.length; index += 1) {
        const window = sorted[index]!;
        if (keys.has(window.key)) throw badRequest('Each collection window needs a unique key.');
        keys.add(window.key);
        const previous = sorted[index - 1];
        if (previous && previous.end > window.start) {
          throw badRequest('Collection windows cannot overlap.');
        }
      }
    }
    await saveSettings(db, next);
    await writeAudit(db, req.user!, 'settings.updated', 'app_settings', 'general', {
      fields: Object.keys(req.body),
    });
    ok(res, { settings: next, gateway_configured: env.paymentGatewayConfigured });
  }),
);

// ---------------------------------------------------------------------------
// CSV exports (administrator only, server-generated, filter-aware)
// ---------------------------------------------------------------------------

const EXPORT_ROW_LIMIT = 2000;

adminOpsRouter.get(
  '/export/bookings',
  validate({ query: bookingListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      status?: string;
      category?: string;
      dateFrom?: string;
      dateTo?: string;
    };
    const db = getDb();
    const result = await listBookings(db, {
      search: query.search,
      status: query.status,
      category: query.category,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      limit: EXPORT_ROW_LIMIT,
      offset: 0,
    });
    const csv = toCsv(result.items, [
      { header: 'Reference', value: (row) => row.reference },
      { header: 'Patient', value: (row) => row.patient_name },
      { header: 'Email', value: (row) => row.patient_email ?? '' },
      { header: 'Phone', value: (row) => row.contact_phone },
      { header: 'City', value: (row) => row.city },
      { header: 'Collection date', value: (row) => row.collection_date },
      { header: 'Window', value: (row) => row.window_label },
      { header: 'Status', value: (row) => row.status },
      {
        header: 'Tests',
        value: (row) => (row.tests ?? []).map((test: { test_name: string }) => test.test_name).join('; '),
      },
      { header: 'Subtotal (PKR)', value: (row) => row.subtotal },
      { header: 'Payment status', value: (row) => row.payment?.status ?? 'unpaid' },
      { header: 'Payment reference', value: (row) => row.payment?.payment_reference ?? '' },
      { header: 'Submitted at', value: (row) => row.created_at },
    ]);
    await writeAudit(db, req.user!, 'export.bookings', 'export', 'bookings', {
      rowCount: result.items.length,
    });
    sendCsv(res, `skylab-bookings-${todayInAppTz()}.csv`, csv);
  }),
);

adminOpsRouter.get(
  '/export/patients',
  validate({ query: patientQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      city?: string;
      status?: 'active' | 'inactive';
    };
    const db = getDb();
    const result = await listPatients(db, {
      search: query.search,
      city: query.city,
      status: query.status,
      limit: EXPORT_ROW_LIMIT,
      offset: 0,
    });
    const csv = toCsv(result.items, [
      { header: 'Full name', value: (row) => row.full_name },
      { header: 'Email', value: (row) => row.email ?? '' },
      { header: 'Phone', value: (row) => row.phone ?? '' },
      { header: 'City', value: (row) => row.city ?? '' },
      { header: 'Date of birth', value: (row) => row.date_of_birth ?? '' },
      { header: 'Bookings', value: (row) => row.bookings_count },
      { header: 'Published reports', value: (row) => row.published_reports },
      { header: 'Active', value: (row) => (row.is_active ? 'yes' : 'no') },
      { header: 'Last booking', value: (row) => row.last_booking_at ?? '' },
      { header: 'Joined', value: (row) => row.created_at },
    ]);
    await writeAudit(db, req.user!, 'export.patients', 'export', 'patients', {
      rowCount: result.items.length,
    });
    sendCsv(res, `skylab-patients-${todayInAppTz()}.csv`, csv);
  }),
);

adminOpsRouter.get(
  '/export/reports',
  validate({ query: adminReportQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { status?: string; search?: string };
    const db = getDb();
    const result = await listAdminReports(db, {
      status: query.status,
      search: query.search,
      limit: EXPORT_ROW_LIMIT,
      offset: 0,
    });
    const csv = toCsv(result.items, [
      { header: 'File name', value: (row) => row.file_name },
      { header: 'Version', value: (row) => row.version },
      { header: 'Status', value: (row) => row.status },
      { header: 'Patient', value: (row) => row.patient_name ?? '' },
      { header: 'Patient email', value: (row) => row.patient_email ?? '' },
      { header: 'Booking reference', value: (row) => row.booking_reference },
      { header: 'Booking status', value: (row) => row.booking_status },
      { header: 'Published at', value: (row) => row.published_at ?? '' },
      { header: 'Created at', value: (row) => row.created_at },
    ]);
    await writeAudit(db, req.user!, 'export.reports', 'export', 'reports', {
      rowCount: result.items.length,
    });
    sendCsv(res, `skylab-reports-${todayInAppTz()}.csv`, csv);
  }),
);

adminOpsRouter.get(
  '/export/audit',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      action?: string;
      entityType?: string;
    };
    const db = getDb();
    const result = await listAuditLogs(db, {
      search: query.search,
      action: query.action,
      entityType: query.entityType,
      limit: EXPORT_ROW_LIMIT,
      offset: 0,
    });
    const csv = toCsv(result.items, [
      { header: 'Timestamp', value: (row) => row.created_at },
      { header: 'Actor email', value: (row) => row.actor_email ?? '' },
      { header: 'Actor role', value: (row) => row.actor_role ?? '' },
      { header: 'Action', value: (row) => row.action },
      { header: 'Entity type', value: (row) => row.entity_type },
      { header: 'Entity ID', value: (row) => row.entity_id ?? '' },
    ]);
    await writeAudit(db, req.user!, 'export.audit', 'export', 'audit', {
      rowCount: result.items.length,
    });
    sendCsv(res, `skylab-activity-${todayInAppTz()}.csv`, csv);
  }),
);
