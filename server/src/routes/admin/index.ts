import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth';
import { adminTestsRouter } from './tests.routes';
import { adminBookingsRouter } from './bookings.routes';
import { adminSlotsRouter } from './slots.routes';
import { adminReportsRouter } from './reports.routes';
import { adminPaymentsRouter } from './payments.routes';
import { adminOpsRouter } from './ops.routes';

export const adminRouter = Router();

adminRouter.use(authenticate, requireAdmin);

adminRouter.use('/tests', adminTestsRouter);
adminRouter.use('/bookings', adminBookingsRouter);
adminRouter.use('/slots', adminSlotsRouter);
adminRouter.use('/reports', adminReportsRouter);
adminRouter.use('/payments', adminPaymentsRouter);
adminRouter.use('/', adminOpsRouter);
