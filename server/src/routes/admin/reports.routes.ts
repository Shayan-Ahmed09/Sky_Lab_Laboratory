import { Router } from 'express';
import { asyncHandler, ok } from '../../lib/http';
import { validate } from '../../middleware/validate';
import { idParamSchema, pagination } from '../../validators/common';
import { adminReportQuerySchema, updateResultsSchema } from '../../validators/reports';
import {
  approveAiDraft,
  generateAiDraft,
  getAdminReport,
  listReportsForAdmin,
  publishReport,
  saveAiDraft,
  updateReportResults,
} from '../../services/report.service';
import { aiExplanationSchema, aiStatus } from '../../services/ai.service';

export const adminReportsRouter = Router();

adminReportsRouter.get(
  '/',
  validate({ query: adminReportQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { status?: string; search?: string; page: number; pageSize: number };
    const { limit, offset } = pagination(query);
    const result = await listReportsForAdmin({ ...query, limit, offset });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

adminReportsRouter.get(
  '/ai-status',
  asyncHandler(async (_req, res) => {
    ok(res, aiStatus());
  }),
);

adminReportsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { report: await getAdminReport(req.params.id) });
  }),
);

adminReportsRouter.patch(
  '/:id/results',
  validate({ params: idParamSchema, body: updateResultsSchema }),
  asyncHandler(async (req, res) => {
    const report = await updateReportResults(req.user!, req.params.id, req.body.items);
    ok(res, { report });
  }),
);

adminReportsRouter.post(
  '/:id/ai-review',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const report = await generateAiDraft(req.user!, req.params.id);
    ok(res, { report });
  }),
);

adminReportsRouter.patch(
  '/:id/ai-review',
  validate({ params: idParamSchema, body: aiExplanationSchema }),
  asyncHandler(async (req, res) => {
    const report = await saveAiDraft(req.user!, req.params.id, req.body);
    ok(res, { report });
  }),
);

adminReportsRouter.post(
  '/:id/ai-review/approve',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const draft = req.body && Object.keys(req.body).length ? aiExplanationSchema.parse(req.body) : undefined;
    const report = await approveAiDraft(req.user!, req.params.id, draft);
    ok(res, { report });
  }),
);

adminReportsRouter.post(
  '/:id/publish',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const report = await publishReport(req.user!, req.params.id);
    ok(res, { report });
  }),
);
