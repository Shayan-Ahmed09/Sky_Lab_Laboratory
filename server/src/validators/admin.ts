import { z } from 'zod';
import { pageQuerySchema } from './common';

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
  }),
);
