import { Router } from 'express';
import { asyncHandler, ok } from '../../lib/http';
import { validate } from '../../middleware/validate';
import { idParamSchema, pagination } from '../../validators/common';
import { adminReportQuerySchema, updateResultsSchema } from '../../validators/reports';
import {
  getAdminReport,
  listReportsForAdmin,
  publishReport,
  updateReportResults,
} from '../../services/report.service';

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
  '/:id/publish',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const report = await publishReport(req.user!, req.params.id);
    ok(res, { report });
  }),
);
