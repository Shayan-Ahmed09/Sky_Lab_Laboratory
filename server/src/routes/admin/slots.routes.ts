import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, created, ok } from '../../lib/http';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { validate } from '../../middleware/validate';
import { dateStringSchema, idParamSchema } from '../../validators/common';
import {
  createSlotSchema,
  dateEnabledSchema,
  generateSlotsSchema,
  updateSlotSchema,
} from '../../validators/tests';
import { getDb } from '../../db/adapter';
import {
  countActiveBookings,
  createSlot,
  deleteSlot,
  generateSlots,
  getSlot,
  listSlots,
  setDateEnabled,
  slotBookingCount,
  updateSlot,
} from '../../repositories/slots.repo';
import { todayInAppTz } from '../../lib/time';
import { writeAudit } from '../../repositories/audit.repo';

export const adminSlotsRouter = Router();

const slotQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

adminSlotsRouter.get(
  '/',
  validate({ query: slotQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { from?: string; to?: string };
    const from = query.from ?? todayInAppTz();
    const to = query.to ?? from;
    const slots = await listSlots(getDb(), { from, to, includeDisabled: true });
    ok(res, { slots });
  }),
);

adminSlotsRouter.post(
  '/',
  validate({ body: createSlotSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const body = req.body;
    if (body.slotDate < todayInAppTz()) {
      throw badRequest('New collection slots cannot be created in the past.');
    }
    const existing = await db.query(
      'SELECT id FROM collection_slots WHERE slot_date = $1 AND start_time = $2 AND end_time = $3',
      [body.slotDate, body.startTime, body.endTime],
    );
    if (existing.length) throw conflict('A collection window with these times already exists.');
    const slot = await createSlot(db, {
      slot_date: body.slotDate,
      start_time: body.startTime,
      end_time: body.endTime,
      label: body.label,
      capacity: body.capacity,
      is_enabled: body.isEnabled ?? true,
    });
    await writeAudit(db, req.user!, 'slot.created', 'collection_slot', slot.id, {
      date: slot.slot_date,
      window: `${slot.start_time}-${slot.end_time}`,
    });
    created(res, { slot });
  }),
);

adminSlotsRouter.post(
  '/generate',
  validate({ body: generateSlotsSchema }),
  asyncHandler(async (req, res) => {
    const { from, to } = req.body;
    if (from < todayInAppTz()) throw badRequest('Choose a start date from today onwards.');
    const result = await generateSlots(getDb(), { from, to });
    await writeAudit(getDb(), req.user!, 'slots.generated', 'collection_slot', `${from}:${to}`, result);
    ok(res, result);
  }),
);

adminSlotsRouter.patch(
  '/date/:date',
  validate({ params: z.object({ date: dateStringSchema }), body: z.object({ enabled: z.boolean() }).strict() }),
  asyncHandler(async (req, res) => {
    const updated = await setDateEnabled(getDb(), req.params.date, req.body.enabled);
    await writeAudit(getDb(), req.user!, 'slots.day_toggled', 'collection_slot', req.params.date, {
      enabled: req.body.enabled,
      affected: updated,
    });
    ok(res, { updated });
  }),
);

adminSlotsRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateSlotSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const slot = await getSlot(db, req.params.id);
    if (!slot) throw notFound('Collection slot not found.');
    if (req.body.capacity !== undefined) {
      const booked = await countActiveBookings(db, req.params.id);
      if (req.body.capacity < booked) {
        throw conflict(`Capacity cannot be lower than the ${booked} active booking(s) already in this window.`);
      }
    }
    const updated = await updateSlot(db, req.params.id, {
      label: req.body.label,
      capacity: req.body.capacity,
      is_enabled: req.body.isEnabled,
    });
    await writeAudit(db, req.user!, 'slot.updated', 'collection_slot', req.params.id, {
      fields: Object.keys(req.body),
    });
    ok(res, { slot: updated });
  }),
);

adminSlotsRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const slot = await getSlot(db, req.params.id);
    if (!slot) throw notFound('Collection slot not found.');
    const bookings = await slotBookingCount(db, req.params.id);
    if (bookings > 0) {
      throw conflict('This window has booking records and cannot be deleted. Disable it instead to preserve history.');
    }
    await deleteSlot(db, req.params.id);
    await writeAudit(db, req.user!, 'slot.deleted', 'collection_slot', req.params.id, {
      date: slot.slot_date,
      window: `${slot.start_time}-${slot.end_time}`,
    });
    ok(res, { deleted: true });
  }),
);
