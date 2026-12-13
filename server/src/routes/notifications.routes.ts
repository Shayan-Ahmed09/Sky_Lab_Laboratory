import { Router } from 'express';
import { asyncHandler, ok } from '../lib/http';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { notificationQuerySchema } from '../validators/notifications';
import { idParamSchema } from '../validators/common';
import { getDb } from '../db/adapter';
import {
  listNotifications,
  markAllRead,
  markNotificationRead,
  unreadCount,
} from '../repositories/notifications.repo';
import { notFound } from '../lib/errors';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get(
  '/',
  validate({ query: notificationQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { unreadOnly: boolean };
    const db = getDb();
    const [notifications, unread] = await Promise.all([
      listNotifications(db, req.user!.id, query.unreadOnly),
      unreadCount(db, req.user!.id),
    ]);
    ok(res, { notifications, unread });
  }),
);

notificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await markAllRead(getDb(), req.user!.id);
    ok(res, { unread: 0 });
  }),
);

notificationsRouter.patch(
  '/:id/read',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const notification = await markNotificationRead(getDb(), req.user!.id, req.params.id);
    if (!notification) throw notFound('Notification not found.');
    const unread = await unreadCount(getDb(), req.user!.id);
    ok(res, { notification, unread });
  }),
);
