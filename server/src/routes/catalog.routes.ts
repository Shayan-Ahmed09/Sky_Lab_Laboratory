import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ok } from '../lib/http';
import { notFound } from '../lib/errors';
import { validate } from '../middleware/validate';
import { getDb } from '../db/adapter';
import { getTest, listCategories, listTests } from '../repositories/tests.repo';
import { testQuerySchema } from '../validators/tests';
import { uuidSchema } from '../validators/common';
import { groupAvailability } from '../repositories/slots.repo';

export const catalogRouter = Router();

catalogRouter.get(
  '/tests',
  validate({ query: testQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { search?: string; category?: string; sampleType?: string };
    const tests = await listTests(getDb(), { ...query, activeOnly: true });
    ok(res, { tests });
  }),
);

catalogRouter.get(
  '/tests/categories',
  asyncHandler(async (_req, res) => {
    const categories = await listCategories(getDb());
    const tests = await listTests(getDb(), { activeOnly: true });
    const sampleTypes = [...new Set(tests.map((test) => test.sample_type))].sort();
    ok(res, { categories, sample_types: sampleTypes });
  }),
);

catalogRouter.get(
  '/tests/:id',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const test = await getTest(getDb(), req.params.id, true);
    if (!test) throw notFound('That diagnostic test is not available.');
    ok(res, { test });
  }),
);

catalogRouter.get(
  '/availability',
  validate({
    query: z.object({
      days: z.coerce.number().int().min(1).max(60).default(21),
      from: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { days: number; from?: string };
    const days = await groupAvailability(getDb(), { days: query.days, from: query.from });
    ok(res, { days, timezone: process.env.APP_TIMEZONE || 'Asia/Karachi' });
  }),
);
