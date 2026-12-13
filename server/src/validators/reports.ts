import { z } from 'zod';
import { pageQuerySchema, strictText } from './common';

export const resultItemSchema = z
  .object({
    parameterName: strictText(1, 160, 'Parameter name'),
    testName: z.string().trim().max(160).optional().or(z.literal('')),
    valueNumeric: z.union([z.coerce.number().finite(), z.literal(''), z.null()]).optional(),
    valueText: z.string().trim().max(300).optional().or(z.literal('')),
    unit: z.string().trim().max(60).optional().or(z.literal('')),
    referenceMin: z.union([z.coerce.number().finite(), z.literal(''), z.null()]).optional(),
    referenceMax: z.union([z.coerce.number().finite(), z.literal(''), z.null()]).optional(),
    referenceText: z.string().trim().max(160).optional().or(z.literal('')),
    comment: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .strict()
  .superRefine((value, ctx) => {
    const hasNumeric = typeof value.valueNumeric === 'number';
    const hasText = typeof value.valueText === 'string' && value.valueText.length > 0;
    if (!hasNumeric && !hasText) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a numeric or text result for this parameter.',
        path: ['valueNumeric'],
      });
    }
    if (
      typeof value.referenceMin === 'number' &&
      typeof value.referenceMax === 'number' &&
      value.referenceMin > value.referenceMax
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'The reference minimum cannot be greater than the maximum.',
        path: ['referenceMin'],
      });
    }
  });

export const updateResultsSchema = z
  .object({
    items: z.array(resultItemSchema).max(100),
  })
  .strict();

export const publishReportSchema = z
  .object({
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .optional();

export const clientReportQuerySchema = pageQuerySchema.merge(
  z.object({
    search: z.string().trim().max(120).optional(),
    category: z.string().trim().max(100).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
  }),
);

export const adminReportQuerySchema = pageQuerySchema.merge(
  z.object({
    status: z.string().trim().max(60).optional(),
    search: z.string().trim().max(120).optional(),
  }),
);
