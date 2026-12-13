import { z } from 'zod';
import {
  dateStringSchema,
  optionalPhoneSchema,
  pageQuerySchema,
  phoneSchema,
  strictText,
  uuidSchema,
} from './common';

export const createBookingSchema = z
  .object({
    testIds: z.array(uuidSchema).min(1, 'Select at least one test.').max(12, 'Select up to 12 tests per booking.'),
    slotId: uuidSchema,
    patientName: strictText(3, 120, 'Full name'),
    contactPhone: phoneSchema,
    addressLine: strictText(10, 300, 'Collection address'),
    city: strictText(2, 80, 'City'),
    dateOfBirth: dateStringSchema,
    emergencyContact: optionalPhoneSchema,
    notes: z.string().trim().max(500, 'Notes are limited to 500 characters.').optional().or(z.literal('')),
    preparationAcknowledged: z.literal(true, {
      errorMap: () => ({ message: 'Confirm that you have read the preparation instructions.' }),
    }),
  })
  .strict();

export const bookingListQuerySchema = pageQuerySchema.merge(
  z.object({
    search: z.string().trim().max(120).optional(),
    status: z.string().trim().max(200).optional(),
    category: z.string().trim().max(100).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
  }),
);

export const cancelBookingSchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const approveBookingSchema = z
  .object({
    collector: z.string().trim().max(120).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const rejectBookingSchema = z
  .object({
    reason: strictText(5, 500, 'Reason'),
  })
  .strict();

export const updateStatusSchema = z
  .object({
    status: z.enum([
      'approved',
      'collector_assigned',
      'sample_collected',
      'received_at_lab',
      'processing',
      'report_ready',
      'completed',
      'cancelled',
    ]),
    note: z.string().trim().max(500).optional(),
    cancellationReason: z.string().trim().max(500).optional(),
  })
  .strict();

export const rescheduleSchema = z
  .object({
    slotId: uuidSchema,
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const collectorSchema = z
  .object({
    collector: strictText(2, 120, 'Collector name'),
  })
  .strict();

export const adminNotesSchema = z
  .object({
    adminNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  })
  .strict();

export const availabilityQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(60).default(21),
  from: z.string().optional(),
});
