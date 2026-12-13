import { z } from 'zod';
import { dateStringSchema, uuidSchema } from './common';

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time such as 08:00.');

export const createSlotSchema = z
  .object({
    slotDate: dateStringSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    label: z.string().trim().min(1).max(60),
    capacity: z.coerce.number().int().min(1).max(200),
    isEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.endTime > value.startTime, {
    message: 'The end time must be after the start time.',
    path: ['endTime'],
  });

export const updateSlotSchema = z
  .object({
    label: z.string().trim().min(1).max(60).optional(),
    capacity: z.coerce.number().int().min(1).max(200).optional(),
    isEnabled: z.boolean().optional(),
  })
  .strict();

export const generateSlotsSchema = z
  .object({
    from: dateStringSchema,
    to: dateStringSchema,
  })
  .strict()
  .refine((value) => value.to >= value.from, {
    message: 'The end date must be on or after the start date.',
    path: ['to'],
  });

export const dateEnabledSchema = z
  .object({
    date: dateStringSchema,
    enabled: z.boolean(),
  })
  .strict();

export const slotListQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export const slotWindowSchema = z
  .object({
    key: z.string().trim().min(1).max(30),
    label: z.string().trim().min(1).max(60),
    start: timeSchema,
    end: timeSchema,
    capacity: z.coerce.number().int().min(1).max(200),
  })
  .refine((value) => value.end > value.start, {
    message: 'Window end time must be after the start time.',
    path: ['end'],
  });

export const updateSettingsSchema = z
  .object({
    slotWindows: z.array(slotWindowSchema).min(1).max(6).optional(),
    closedWeekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
    bookingHorizonDays: z.coerce.number().int().min(1).max(60).optional(),
    allowPatientCancellation: z.boolean().optional(),
    supportEmail: z.string().email().max(160).optional(),
    supportPhone: z.string().trim().max(40).optional(),
    supportHours: z.string().trim().max(120).optional(),
    paymentMode: z.enum(['manual', 'gateway']).optional(),
    paymentRequired: z.boolean().optional(),
    homeCollectionFee: z.coerce.number().min(0).max(100_000).optional(),
    easypaisaReceivingNumber: z
      .string()
      .trim()
      .regex(/^0?3\d{9}$/, 'Enter a valid Easypaisa mobile number (for example 03113496516).')
      .optional(),
    easypaisaAccountTitle: z.string().trim().min(2).max(80).optional(),
  })
  .strict();

export const testQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(100).optional(),
  sampleType: z.string().trim().max(60).optional(),
});

export const createTestSchema = z
  .object({
    testCode: z
      .string()
      .trim()
      .min(2, 'A test code is required.')
      .max(30)
      .regex(/^[A-Za-z0-9-]+$/, 'Test codes may contain letters, numbers and hyphens.'),
    name: z.string().trim().min(2).max(160),
    categoryId: uuidSchema,
    description: z.string().trim().min(10, 'Add a short description.').max(2000),
    purpose: z.string().trim().max(2000).optional().or(z.literal('')),
    sampleType: z.enum(['Blood', 'Urine', 'Stool', 'Swab', 'Other']),
    preparationInstructions: z.string().trim().max(3000).optional().or(z.literal('')),
    fastingRequired: z.boolean(),
    fastingHours: z.coerce.number().min(0).max(48).nullable().optional(),
    turnaroundHours: z.coerce.number().int().min(0).max(720),
    price: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
    disclaimer: z.string().trim().max(2000).optional().or(z.literal('')),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => !value.fastingRequired || (value.fastingHours ?? 0) > 0, {
    message: 'Provide the fasting duration when fasting is required.',
    path: ['fastingHours'],
  });

export const updateTestSchema = createTestSchema.innerType().partial();

export const testStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional().or(z.literal('')),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCategorySchema = createCategorySchema.partial();
