import { z } from 'zod';
import { dateStringSchema, optionalPhoneSchema, pageQuerySchema, strictText } from './common';

export const auditQuerySchema = pageQuerySchema.merge(
  z.object({
    search: z.string().trim().max(120).optional(),
    action: z.string().trim().max(80).optional(),
    entityType: z.string().trim().max(60).optional(),
  }),
);

export const patientQuerySchema = pageQuerySchema.merge(
  z.object({
    search: z.string().trim().max(120).optional(),
    city: z.string().trim().max(80).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
);

export const adminUpdatePatientSchema = z
  .object({
    fullName: strictText(2, 120, 'Full name').optional(),
    phone: optionalPhoneSchema,
    dateOfBirth: z.union([dateStringSchema, z.literal(''), z.null()]).optional(),
    addressLine: z.string().trim().max(300).optional().or(z.literal('')),
    city: z.string().trim().max(80).optional().or(z.literal('')),
    emergencyContact: optionalPhoneSchema,
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update.',
  });
