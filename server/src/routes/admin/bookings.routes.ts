import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, ok } from '../../lib/http';
import { badRequest, notFound } from '../../lib/errors';
import { validate } from '../../middleware/validate';
import {
  bookingListQuerySchema,
  approveBookingSchema,
  collectorSchema,
  rejectBookingSchema,
  rescheduleSchema,
  updateStatusSchema,
  adminNotesSchema,
} from '../../validators/bookings';
import { idParamSchema, pagination } from '../../validators/common';
import {
  approveBooking,
  assignCollector,
  getBookingForActor,
  listAdminBookings,
  rejectBooking,
  rescheduleBooking,
  transitionBookingStatus,
  updateAdminNotes,
} from '../../services/booking.service';
import { uploadReport } from '../../services/report.service';
import { env } from '../../config/env';

export const adminBookingsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
});

adminBookingsRouter.get(
  '/',
  validate({ query: bookingListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as {
      search?: string;
      status?: string;
      category?: string;
      dateFrom?: string;
      dateTo?: string;
      page: number;
      pageSize: number;
    };
    const { limit, offset } = pagination(query);
    const result = await listAdminBookings({ ...query, limit, offset });
    ok(res, { ...result, page: query.page, pageSize: query.pageSize });
  }),
);

adminBookingsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    ok(res, { booking: await getBookingForActor(req.user!, req.params.id) });
  }),
);

adminBookingsRouter.post(
  '/:id/approve',
  validate({ params: idParamSchema, body: approveBookingSchema }),
  asyncHandler(async (req, res) => {
    const booking = await approveBooking(req.user!, req.params.id, req.body);
    ok(res, { booking });
  }),
);

adminBookingsRouter.post(
  '/:id/reject',
  validate({ params: idParamSchema, body: rejectBookingSchema }),
  asyncHandler(async (req, res) => {
    const booking = await rejectBooking(req.user!, req.params.id, req.body.reason);
    ok(res, { booking });
  }),
);

adminBookingsRouter.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: updateStatusSchema }),
  asyncHandler(async (req, res) => {
    const booking = await transitionBookingStatus(
      req.user!,
      req.params.id,
      req.body.status,
      { note: req.body.note, cancellationReason: req.body.cancellationReason },
    );
    ok(res, { booking });
  }),
);

adminBookingsRouter.patch(
  '/:id/schedule',
  validate({ params: idParamSchema, body: rescheduleSchema }),
  asyncHandler(async (req, res) => {
    const booking = await rescheduleBooking(req.user!, req.params.id, req.body);
    ok(res, { booking });
  }),
);

adminBookingsRouter.patch(
  '/:id/collector',
  validate({ params: idParamSchema, body: collectorSchema }),
  asyncHandler(async (req, res) => {
    const booking = await assignCollector(req.user!, req.params.id, req.body.collector);
    ok(res, { booking });
  }),
);

adminBookingsRouter.patch(
  '/:id/notes',
  validate({ params: idParamSchema, body: adminNotesSchema }),
  asyncHandler(async (req, res) => {
    const booking = await updateAdminNotes(req.user!, req.params.id, req.body.adminNotes ?? '');
    ok(res, { booking });
  }),
);

adminBookingsRouter.post(
  '/:id/reports',
  validate({ params: idParamSchema }),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('Choose a PDF, PNG or JPEG report file to upload.');
    const report = await uploadReport(req.user!, req.params.id, req.file);
    if (!report) throw notFound('Booking not found.');
    res.status(201).json({ data: { report } });
  }),
);
