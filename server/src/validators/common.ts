import { z } from 'zod';

export const uuidSchema = z.string().uuid('That identifier is not valid.');

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const pagination = (query: { page?: number; pageSize?: number }) => {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  return { limit: pageSize, offset: (page - 1) * pageSize, page, pageSize };
};

export const phoneSchema = z
  .string()
  .trim()
  .min(7, 'Enter a valid contact number.')
  .max(24, 'That phone number is too long.')
  .regex(/^\+?[\d\s\-()]+$/, 'Phone numbers may only contain digits, spaces, +, - and parentheses.')
  .refine((value) => value.replace(/\D/g, '').length >= 7, 'Enter a valid contact number.');

export const optionalPhoneSchema = z
  .union([phoneSchema, z.literal('')])
  .optional()
  .transform((value) => (value === '' ? undefined : value));

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'That date does not exist.');

export const searchQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
});

export const idParamSchema = z.object({ id: uuidSchema });

export const strictText = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} must be at least ${min} characters.`).max(max, `${label} is too long.`);
