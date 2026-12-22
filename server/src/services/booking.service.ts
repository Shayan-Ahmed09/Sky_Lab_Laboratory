import { getDb } from '../db/adapter';
import type { Queryable } from '../db/adapter';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { ageFromDateOfBirth, todayInAppTz } from '../lib/time';
import { generateBookingReference } from '../lib/reference';
import {
  addStatusHistory,
  findPublishedReportForBooking,
  getBookingDetail,
  getBookingForUpdate,
  insertBooking,
  insertBookingTests,
  listBookings,
  referenceExists,
  setBookingStatus,
  updateBooking,
} from '../repositories/bookings.repo';
import { countActiveBookings, getSlot, listSlots } from '../repositories/slots.repo';
import { getSettings } from '../repositories/settings.repo';
import { getTestByIds } from '../repositories/tests.repo';
import { getLatestPaymentForBooking } from '../repositories/payments.repo';
import { createNotification } from '../repositories/notifications.repo';
import { writeAudit } from '../repositories/audit.repo';
import { handleBookingClosed } from './payment.service';
import type { AuthUser } from '../types/express';

export const BOOKING_STATUSES = [
  'pending_review',
  'approved',
  'collector_assigned',
  'sample_collected',
  'received_at_lab',
  'processing',
  'report_ready',
  'completed',
  'rejected',
  'cancelled',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Allowed administrative transitions. Patients may only cancel early states.
 * Once a booking is approved, staff can jump straight to any later stage so
 * routine collections do not require a separate click for every status.
 */
export const STATUS_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending_review: ['approved', 'rejected', 'cancelled'],
  approved: [
    'collector_assigned',
    'sample_collected',
    'received_at_lab',
    'processing',
    'report_ready',
    'completed',
    'cancelled',
  ],
  collector_assigned: ['sample_collected', 'received_at_lab', 'processing', 'report_ready', 'completed', 'cancelled'],
  sample_collected: ['received_at_lab', 'processing', 'report_ready', 'completed', 'cancelled'],
  received_at_lab: ['processing', 'report_ready', 'completed', 'cancelled'],
  processing: ['report_ready', 'completed', 'cancelled'],
  report_ready: ['completed', 'cancelled'],
  completed: [],
  rejected: [],
  cancelled: [],
};

export const PATIENT_CANCELLABLE: BookingStatus[] = ['pending_review', 'approved'];

export function statusIsActive(status: string): boolean {
  return !['completed', 'rejected', 'cancelled'].includes(status);
}

function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Server-authoritative pricing summary attached to every booking response.
 * `subtotal` comes from the immutable booking_tests price snapshot; the fee is
 * the currently configured home collection fee.
 */
function withTotals<T extends Record<string, any>>(booking: T, fee: number): T {
  const subtotal = roundMoney(booking.subtotal ?? 0);
  const homeCollectionFee = roundMoney(fee ?? 0);
  return {
    ...booking,
    subtotal,
    home_collection_fee: homeCollectionFee,
    total: roundMoney(subtotal + homeCollectionFee),
  };
}

const STATUS_NOTIFICATION: Record<string, { type: string; title: string; message: string }> = {
  approved: {
    type: 'booking_approved',
    title: 'Booking approved',
    message: 'Your home collection request has been approved. Please review the scheduled visit details.',
  },
  collector_assigned: {
    type: 'booking_updated',
    title: 'Sample collector assigned',
    message: 'A collector has been assigned to your home sample collection visit.',
  },
  sample_collected: {
    type: 'booking_updated',
    title: 'Sample collected',
    message: 'Your sample has been collected. It will be received at the laboratory for processing.',
  },
  received_at_lab: {
    type: 'booking_updated',
    title: 'Sample received at the laboratory',
    message: 'The laboratory has received your sample and will begin processing.',
  },
  processing: {
    type: 'booking_updated',
    title: 'Tests in progress',
    message: 'Your sample is now being processed by the laboratory.',
  },
  report_ready: {
    type: 'report_published',
    title: 'Report ready',
    message: 'Your report has been published. You can view it in My Reports.',
  },
  completed: {
    type: 'booking_updated',
    title: 'Booking completed',
    message: 'This booking is complete. Your published reports remain available in My Reports.',
  },
  cancelled: {
    type: 'booking_cancelled',
    title: 'Booking cancelled',
    message: 'This booking has been cancelled.',
  },
  rejected: {
    type: 'booking_rejected',
    title: 'Booking request declined',
    message: 'Your booking request could not be accepted. Review the reason in the booking details.',
  },
};

async function notifyStatus(
  q: Queryable,
  booking: { id: string; patient_id: string; reference: string },
  status: string,
  extraMessage?: string,
): Promise<void> {
  const template = STATUS_NOTIFICATION[status];
  if (!template) return;
  await createNotification(q, {
    userId: booking.patient_id,
    type: template.type,
    title: template.title,
    message: extraMessage ? `${template.message} ${extraMessage}` : template.message,
    entityType: 'booking',
    entityId: booking.id,
  });
}

export async function createBooking(
  actor: AuthUser,
  input: {
    testIds: string[];
    slotId: string;
    patientName: string;
    contactPhone: string;
    addressLine: string;
    city: string;
    dateOfBirth: string;
    emergencyContact?: string;
    notes?: string;
  },
) {
  const uniqueTestIds = [...new Set(input.testIds)];
  if (uniqueTestIds.length !== input.testIds.length) {
    throw badRequest('Each test can only be selected once.');
  }
  const age = ageFromDateOfBirth(input.dateOfBirth);
  if (age === null || age > 120) {
    throw badRequest('Enter a valid date of birth.');
  }
  const today = todayInAppTz();
  if (input.dateOfBirth >= today) {
    throw badRequest('Date of birth must be in the past.');
  }

  return getDb().transaction(async (q) => {
    const slot = await getSlot(q, input.slotId, true);
    if (!slot) throw badRequest('That collection slot is not available.');
    if (!slot.is_enabled) throw conflict('That collection window has been closed. Choose another time.');
    if (slot.slot_date < today) throw conflict('That collection date has already passed. Choose another date.');

    const booked = await countActiveBookings(q, input.slotId);
    if (booked >= Number(slot.capacity)) {
      throw conflict('That collection window is fully booked. Please choose another slot.');
    }

    const tests = await getTestByIds(q, uniqueTestIds);
    if (tests.length !== uniqueTestIds.length) {
      throw badRequest('One or more selected tests are no longer available.');
    }
    if (tests.some((test) => !test.is_active)) {
      throw badRequest('One or more selected tests are currently unavailable.');
    }

    let reference = '';
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const candidate = generateBookingReference(slot.slot_date);
      if (!(await referenceExists(q, candidate))) {
        reference = candidate;
        break;
      }
    }
    if (!reference) throw conflict('We could not allocate a booking reference. Please retry.');

    const booking = await insertBooking(q, {
      reference,
      patient_id: actor.id,
      slot_id: input.slotId,
      collection_date: slot.slot_date,
      window_label: slot.label,
      window_start: slot.start_time,
      window_end: slot.end_time,
      patient_name: input.patientName,
      contact_phone: input.contactPhone,
      address_line: input.addressLine,
      city: input.city,
      date_of_birth: input.dateOfBirth,
      emergency_contact: input.emergencyContact ?? null,
      notes: input.notes?.trim() || null,
      status: 'pending_review',
    });

    await insertBookingTests(q, booking.id, tests);
    await addStatusHistory(q, {
      bookingId: booking.id,
      fromStatus: null,
      toStatus: 'pending_review',
      actorId: actor.id,
      actorRole: actor.role,
      note: 'Booking request submitted by patient.',
    });
    await createNotification(q, {
      userId: actor.id,
      type: 'booking_submitted',
      title: 'Booking request submitted',
      message: `Request ${reference} was received and is awaiting laboratory review.`,
      entityType: 'booking',
      entityId: booking.id,
    });

    const settings = await getSettings(q);
    return withTotals((await getBookingDetail(q, booking.id))!, settings.homeCollectionFee);
  });
}

export async function listMyBookings(
  actor: AuthUser,
  filters: { search?: string; status?: string; category?: string; limit: number; offset: number },
) {
  const settings = await getSettings(getDb());
  const result = await listBookings(getDb(), { ...filters, patientId: actor.id });
  return {
    ...result,
    items: result.items.map((booking) => withTotals(booking, settings.homeCollectionFee)),
  };
}

export async function listAdminBookings(filters: {
  search?: string;
  status?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  limit: number;
  offset: number;
}) {
  const settings = await getSettings(getDb());
  const result = await listBookings(getDb(), filters);
  return {
    ...result,
    items: result.items.map((booking) => withTotals(booking, settings.homeCollectionFee)),
  };
}

export async function getBookingForActor(actor: AuthUser, id: string) {
  const booking = await getBookingDetail(getDb(), id);
  if (!booking) throw notFound('Booking not found.');
  if (actor.role !== 'admin' && booking.patient_id !== actor.id) {
    throw notFound('Booking not found.');
  }
  if (actor.role !== 'admin') {
    delete booking.admin_notes;
    booking.reports = (booking.reports as Array<Record<string, unknown>>).filter(
      (report) => report.status === 'published',
    );
    delete booking.patient_email;
    delete booking.patient_profile_phone;
    delete booking.patient_profile_name;
  }
  const settings = await getSettings(getDb());
  return withTotals(booking, settings.homeCollectionFee);
}

export async function cancelBookingByPatient(actor: AuthUser, id: string, reason?: string) {
  return getDb().transaction(async (q) => {
    const booking = await getBookingForUpdate(q, id);
    if (!booking) throw notFound('Booking not found.');
    if (booking.patient_id !== actor.id) throw notFound('Booking not found.');

    const settings = await getSettings(q);
    if (!settings.allowPatientCancellation) {
      throw forbidden('Online cancellation is currently disabled. Please contact SkyLab support.');
    }
    if (!PATIENT_CANCELLABLE.includes(booking.status as BookingStatus)) {
      throw conflict(
        'This booking can no longer be cancelled online because collection has already been scheduled. Please contact support.',
      );
    }
    const published = await findPublishedReportForBooking(q, id);
    if (published) throw conflict('A published report exists for this booking and it cannot be cancelled.');

    await setBookingStatus(q, id, 'cancelled', {
      cancellation_reason: reason?.trim() || 'Cancelled by patient.',
      cancelled_by: actor.id,
    });
    await addStatusHistory(q, {
      bookingId: id,
      fromStatus: booking.status,
      toStatus: 'cancelled',
      actorId: actor.id,
      actorRole: actor.role,
      note: reason?.trim() || 'Cancelled by patient.',
    });
    await handleBookingClosed(
      q,
      booking as any,
      reason?.trim() || 'Booking cancelled by patient.',
    );
    return (await getBookingDetail(q, id))!;
  });
}

export async function approveBooking(
  admin: AuthUser,
  id: string,
  input: { collector?: string; note?: string },
) {
  return getDb().transaction(async (q) => {
    const booking = await getBookingForUpdate(q, id);
    if (!booking) throw notFound('Booking not found.');
    if (booking.status !== 'pending_review') {
      throw conflict('Only bookings awaiting review can be approved.');
    }
    const settings = await getSettings(q);
    if (settings.paymentRequired) {
      const payment = await getLatestPaymentForBooking(q, id);
      if (!payment || payment.status !== 'paid') {
        throw conflict(
          'Payment is required before this booking can be approved. Verify the patient\'s Easypaisa payment first.',
        );
      }
    }
    const nextStatus = input.collector ? 'collector_assigned' : 'approved';
    const fields: Record<string, unknown> = {
      status: nextStatus,
      approved_at: new Date().toISOString(),
    };
    if (input.collector) fields.assigned_collector = input.collector;
    if (input.note) fields.admin_notes = input.note;
    await updateBooking(q, id, fields);
    await addStatusHistory(q, {
      bookingId: id,
      fromStatus: booking.status,
      toStatus: nextStatus,
      actorId: admin.id,
      actorRole: admin.role,
      note: input.note ?? 'Booking approved.',
    });
    await notifyStatus(q, booking as any, 'approved');
    if (nextStatus === 'collector_assigned') {
      await notifyStatus(q, booking as any, 'collector_assigned');
    }
    await writeAudit(q, admin, 'booking.approved', 'booking', id, {
      from: booking.status,
      to: nextStatus,
      collector: input.collector ?? null,
    });
    return (await getBookingDetail(q, id))!;
  });
}

export async function rejectBooking(admin: AuthUser, id: string, reason: string) {
  return getDb().transaction(async (q) => {
    const booking = await getBookingForUpdate(q, id);
    if (!booking) throw notFound('Booking not found.');
    if (!['pending_review', 'approved'].includes(booking.status)) {
      throw conflict('This booking can no longer be rejected.');
    }
    await updateBooking(q, id, {
      status: 'rejected',
      rejection_reason: reason,
    });
    await addStatusHistory(q, {
      bookingId: id,
      fromStatus: booking.status,
      toStatus: 'rejected',
      actorId: admin.id,
      actorRole: admin.role,
      note: reason,
    });
    await notifyStatus(q, booking as any, 'rejected', `Reason: ${reason}`);
    await handleBookingClosed(q, booking as any, `Booking rejected: ${reason}`);
    await writeAudit(q, admin, 'booking.rejected', 'booking', id, {
      from: booking.status,
      to: 'rejected',
    });
    return (await getBookingDetail(q, id))!;
  });
}

export async function transitionBookingStatus(
  admin: AuthUser,
  id: string,
  target: BookingStatus,
  options: { note?: string; cancellationReason?: string },
) {
  return getDb().transaction(async (q) => {
    const booking = await getBookingForUpdate(q, id);
    if (!booking) throw notFound('Booking not found.');
    const current = booking.status as BookingStatus;
    if (!STATUS_TRANSITIONS[current]?.includes(target)) {
      throw conflict(`A booking cannot move from "${current}" to "${target}".`);
    }
    if (['report_ready', 'completed'].includes(target)) {
      const published = await findPublishedReportForBooking(q, id);
      if (!published) throw conflict('Publish a report before marking this booking as report ready.');
    }
    if (target === 'cancelled' && !options.cancellationReason?.trim()) {
      throw badRequest('Provide a cancellation reason.');
    }
    if (target === 'completed') {
      await setBookingStatus(q, id, target, { completed_at: new Date().toISOString() });
    } else if (target === 'cancelled') {
      await setBookingStatus(q, id, target, {
        cancellation_reason: options.cancellationReason!.trim(),
        cancelled_by: admin.id,
      });
    } else {
      await setBookingStatus(q, id, target);
    }
    await addStatusHistory(q, {
      bookingId: id,
      fromStatus: current,
      toStatus: target,
      actorId: admin.id,
      actorRole: admin.role,
      note: options.note ?? options.cancellationReason ?? null,
    });
    await notifyStatus(q, booking as any, target, options.cancellationReason ? `Reason: ${options.cancellationReason}` : undefined);
    if (target === 'cancelled') {
      await handleBookingClosed(
        q,
        booking as any,
        options.cancellationReason?.trim() || 'Booking cancelled by the laboratory.',
      );
    }
    await writeAudit(q, admin, 'booking.status_changed', 'booking', id, {
      from: current,
      to: target,
    });
    return (await getBookingDetail(q, id))!;
  });
}

export async function rescheduleBooking(
  admin: AuthUser,
  id: string,
  input: { slotId: string; note?: string },
) {
  return getDb().transaction(async (q) => {
    const booking = await getBookingForUpdate(q, id);
    if (!booking) throw notFound('Booking not found.');
    if (!statusIsActive(booking.status) || booking.status === 'report_ready') {
      throw conflict('This booking can no longer be rescheduled.');
    }
    const slot = await getSlot(q, input.slotId, true);
    if (!slot) throw badRequest('The selected slot does not exist.');
    if (!slot.is_enabled) throw conflict('That collection window is closed.');
    if (slot.slot_date < todayInAppTz()) throw conflict('That collection date has already passed.');

    const activeRows = await q.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM bookings
       WHERE slot_id = $1 AND status NOT IN ('rejected','cancelled') AND id <> $2`,
      [input.slotId, id],
    );
    if (Number(activeRows[0]?.count ?? 0) >= Number(slot.capacity)) {
      throw conflict('That collection window is fully booked.');
    }

    await updateBooking(q, id, {
      slot_id: input.slotId,
      collection_date: slot.slot_date,
      window_label: slot.label,
      window_start: slot.start_time,
      window_end: slot.end_time,
    });
    await addStatusHistory(q, {
      bookingId: id,
      fromStatus: booking.status,
      toStatus: booking.status,
      actorId: admin.id,
      actorRole: admin.role,
      note: input.note ?? `Rescheduled to ${slot.slot_date} (${slot.start_time}–${slot.end_time}).`,
    });
    await notifyStatus(q, booking as any, 'approved', `Your new collection window is ${slot.slot_date} ${slot.start_time}–${slot.end_time}.`);
    await writeAudit(q, admin, 'booking.rescheduled', 'booking', id, {
      fromSlot: booking.slot_id,
      toSlot: input.slotId,
      date: slot.slot_date,
    });
    return (await getBookingDetail(q, id))!;
  });
}

export async function assignCollector(admin: AuthUser, id: string, collector: string) {
  return getDb().transaction(async (q) => {
    const booking = await getBookingForUpdate(q, id);
    if (!booking) throw notFound('Booking not found.');
    if (!statusIsActive(booking.status) || booking.status === 'report_ready') {
      throw conflict('A collector cannot be assigned at this stage.');
    }
    const nextStatus = booking.status === 'approved' ? 'collector_assigned' : booking.status;
    await updateBooking(q, id, { assigned_collector: collector, status: nextStatus });
    if (nextStatus !== booking.status) {
      await addStatusHistory(q, {
        bookingId: id,
        fromStatus: booking.status,
        toStatus: nextStatus,
        actorId: admin.id,
        actorRole: admin.role,
        note: `Collector assigned: ${collector}`,
      });
      await notifyStatus(q, booking as any, 'collector_assigned');
    }
    await writeAudit(q, admin, 'booking.collector_assigned', 'booking', id, { collector });
    return (await getBookingDetail(q, id))!;
  });
}

export async function updateAdminNotes(admin: AuthUser, id: string, adminNotes: string) {
  const booking = await getBookingForUpdate(getDb(), id);
  if (!booking) throw notFound('Booking not found.');
  await updateBooking(getDb(), id, { admin_notes: adminNotes || null });
  await writeAudit(getDb(), admin, 'booking.notes_updated', 'booking', id, {});
  return (await getBookingDetail(getDb(), id))!;
}

export async function availableSlotsForBooking(q: Queryable, days = 21) {
  const today = todayInAppTz();
  return listSlots(q, { from: today, to: today, includeDisabled: false });
}
