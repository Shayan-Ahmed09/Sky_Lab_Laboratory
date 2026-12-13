import { Router } from 'express';
import { asyncHandler, ok } from '../lib/http';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { clientReportQuerySchema } from '../validators/reports';
import { idParamSchema, pagination } from '../validators/common';
import {
  downloadReport,
  getReportForActor,
  listMyReports,
} from '../services/report.service';

export const reportsRouter = Router();

reportsRouter.use(authenticate);

reportsRouter.get(
  '/my',
  validate({ query: clientReportQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      category?: string;
      dateFrom?: string;
      dateTo?: string;
      page: number;
      pageSize: number;
    };
    const { limit, offset } = pagination(query);
    const result = await listMyReports(req.user!, { ...query, limit, offset });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

reportsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const report = await getReportForActor(req.user!, req.params.id);
    ok(res, { report });
  }),
);

reportsRouter.get(
  '/:id/download',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const download = await downloadReport(req.user!, req.params.id);
    ok(res, download);
  }),
);
