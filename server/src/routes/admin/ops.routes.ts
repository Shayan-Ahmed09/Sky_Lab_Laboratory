import { Router } from 'express';
import { asyncHandler, ok } from '../../lib/http';
import { badRequest, notFound } from '../../lib/errors';
import { validate } from '../../middleware/validate';
import { auditQuerySchema, patientQuerySchema } from '../../validators/admin';
import { idParamSchema, pagination } from '../../validators/common';
import { updateSettingsSchema } from '../../validators/tests';
import { getDb } from '../../db/adapter';
import { getPatientOverview, listPatients } from '../../repositories/profile.repo';
import { listAuditLogs } from '../../repositories/audit.repo';
import { getSettings, saveSettings } from '../../repositories/settings.repo';
import { writeAudit } from '../../repositories/audit.repo';
import { getAdminAnalytics } from '../../services/analytics.service';
import { aiStatus } from '../../services/ai.service';
import { env } from '../../config/env';

export const adminOpsRouter = Router();

adminOpsRouter.get(
  '/analytics',
  asyncHandler(async (_req, res) => {
    ok(res, await getAdminAnalytics());
  }),
);

adminOpsRouter.get(
  '/ai-status',
  asyncHandler(async (_req, res) => {
    ok(res, aiStatus());
  }),
);

adminOpsRouter.get(
  '/patients',
  validate({ query: patientQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { search?: string; page: number; pageSize: number };
    const { limit, offset } = pagination(query);
    const result = await listPatients(getDb(), { search: query.search, limit, offset });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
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
