import { Router } from 'express';
import { asyncHandler, ok } from '../lib/http';
import { authenticate } from '../middleware/auth';
import { getPatientAnalytics } from '../services/analytics.service';

export const analyticsRouter = Router();

analyticsRouter.get(
  '/patient',
  authenticate,
  asyncHandler(async (req, res) => {
    const analytics = await getPatientAnalytics(req.user!);
    ok(res, analytics);
  }),
);
