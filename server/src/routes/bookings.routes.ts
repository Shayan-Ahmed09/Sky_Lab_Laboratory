import { Router } from 'express';
import { asyncHandler, created, ok } from '../lib/http';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { writeLimiter } from '../middleware/rate-limit';
import {
  bookingListQuerySchema,
  cancelBookingSchema,
  createBookingSchema,
} from '../validators/bookings';
import { idParamSchema, pagination } from '../validators/common';
import {
  cancelBookingByPatient,
  createBooking,
  getBookingForActor,
  listMyBookings,
} from '../services/booking.service';

export const bookingsRouter = Router();

bookingsRouter.use(authenticate);

bookingsRouter.post(
  '/',
  writeLimiter,
  validate({ body: createBookingSchema }),
  asyncHandler(async (req, res) => {
    const booking = await createBooking(req.user!, req.body);
    created(res, { booking });
  }),
);

bookingsRouter.get(
  '/my',
  validate({ query: bookingListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { search?: string; status?: string; category?: string; page: number; pageSize: number };
    const { limit, offset } = pagination(query);
    const result = await listMyBookings(req.user!, {
      search: query.search,
      status: query.status,
      category: query.category,
      limit,
      offset,
    });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

bookingsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const booking = await getBookingForActor(req.user!, req.params.id);
    ok(res, { booking });
  }),
);

bookingsRouter.post(
  '/:id/cancel',
  validate({ params: idParamSchema, body: cancelBookingSchema }),
  asyncHandler(async (req, res) => {
    const booking = await cancelBookingByPatient(req.user!, req.params.id, req.body.reason);
    ok(res, { booking });
  }),
);
