import { Router } from 'express';
import path from 'node:path';
import { asyncHandler, ok } from '../lib/http';
import { authRouter } from './auth.routes';
import { profileRouter } from './profile.routes';
import { catalogRouter } from './catalog.routes';
import { bookingsRouter } from './bookings.routes';
import { paymentsRouter } from './payments.routes';
import { reportsRouter } from './reports.routes';
import { notificationsRouter } from './notifications.routes';
import { analyticsRouter } from './analytics.routes';
import { adminRouter } from './admin';
import { getStorage, verifyLocalToken } from '../services/storage.service';
import { notFound as notFoundError } from '../lib/errors';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/', catalogRouter);
apiRouter.use('/bookings', bookingsRouter);
apiRouter.use('/payments', paymentsRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/notifications', notificationsRouter);
apiRouter.use('/analytics', analyticsRouter);
apiRouter.use('/admin', adminRouter);

// Local-storage equivalent of a short-lived Supabase signed URL. The token is
// HMAC-signed and expires after five minutes; it is only created after the API
// has verified ownership of the report.
apiRouter.get(
  '/files/:token',
  asyncHandler(async (req, res) => {
    if (getStorage().mode !== 'local') throw notFoundError('File not found.');
    const decoded = verifyLocalToken(req.params.token);
    if (!decoded) throw notFoundError('This download link has expired. Open the report again to download it.');
    let buffer: Buffer;
    try {
      buffer = await getStorage().readLocal(decoded.key);
    } catch {
      throw notFoundError('The report file could not be found.');
    }
    const extension = path.extname(decoded.key).toLowerCase();
    const contentType =
      extension === '.pdf'
        ? 'application/pdf'
        : extension === '.png'
          ? 'image/png'
          : 'image/jpeg';
    const fileName = path.basename(decoded.key).replace(/^[0-9a-f-]{36}-/, '');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/[^\w.\-]/g, '_')}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  }),
);
