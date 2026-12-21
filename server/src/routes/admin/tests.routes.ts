import { Router } from 'express';
import { asyncHandler, created, ok } from '../../lib/http';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { validate } from '../../middleware/validate';
import { getDb } from '../../db/adapter';
import {
  categoryExists,
  createCategory,
  createTest,
  deleteTest,
  getTest,
  listCategories,
  listTests,
  setTestActive,
  testCodeExists,
  testUsageCount,
  updateCategory,
  updateTest,
} from '../../repositories/tests.repo';
import {
  createCategorySchema,
  createTestSchema,
  testQuerySchema,
  testStatusSchema,
  updateCategorySchema,
  updateTestSchema,
} from '../../validators/tests';
import { idParamSchema } from '../../validators/common';
import { writeAudit } from '../../repositories/audit.repo';
import type { TestInput } from '../../repositories/tests.repo';

export const adminTestsRouter = Router();

function toTestInput(body: Record<string, any>): TestInput {
  return {
    test_code: body.testCode,
    name: body.name,
    category_id: body.categoryId,
    description: body.description,
    purpose: body.purpose,
    sample_type: body.sampleType,
    preparation_instructions: body.preparationInstructions,
    fasting_required: body.fastingRequired,
    fasting_hours: body.fastingRequired ? body.fastingHours ?? null : null,
    turnaround_hours: body.turnaroundHours,
    price: body.price ?? null,
    disclaimer: body.disclaimer,
    is_active: body.isActive,
  };
}

adminTestsRouter.get(
  '/',
  validate({ query: testQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery as { search?: string; category?: string; sampleType?: string };
    const tests = await listTests(getDb(), { ...query, activeOnly: false });
    const categories = await listCategories(getDb(), true);
    ok(res, { tests, categories });
  }),
);

adminTestsRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    ok(res, { categories: await listCategories(getDb(), true) });
  }),
);

adminTestsRouter.post(
  '/',
  validate({ body: createTestSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    if (!(await categoryExists(db, req.body.categoryId))) {
      throw badRequest('Select a valid test category.');
    }
    if (await testCodeExists(db, req.body.testCode)) {
      throw conflict('A test with that code already exists.');
    }
    const test = await createTest(db, toTestInput(req.body), req.user!.id);
    await writeAudit(db, req.user!, 'test.created', 'lab_test', test.id, {
      test_code: test.test_code,
    });
    created(res, { test: await getTest(db, test.id) });
  }),
);

adminTestsRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateTestSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await getTest(db, req.params.id);
    if (!existing) throw notFound('Test not found.');
    const body = req.body as Record<string, any>;
    if (body.categoryId && !(await categoryExists(db, body.categoryId))) {
      throw badRequest('Select a valid test category.');
    }
    if (body.testCode && (await testCodeExists(db, body.testCode, req.params.id))) {
      throw conflict('A test with that code already exists.');
    }
    const input: Partial<TestInput> = {};
    if (body.testCode !== undefined) input.test_code = body.testCode;
    if (body.name !== undefined) input.name = body.name;
    if (body.categoryId !== undefined) input.category_id = body.categoryId;
    if (body.description !== undefined) input.description = body.description;
    if (body.purpose !== undefined) input.purpose = body.purpose;
    if (body.sampleType !== undefined) input.sample_type = body.sampleType;
    if (body.preparationInstructions !== undefined)
      input.preparation_instructions = body.preparationInstructions;
    if (body.fastingRequired !== undefined) input.fasting_required = body.fastingRequired;
    if (body.fastingHours !== undefined) input.fasting_hours = body.fastingHours;
    if (body.turnaroundHours !== undefined) input.turnaround_hours = body.turnaroundHours;
    if (body.price !== undefined) input.price = body.price;
    if (body.disclaimer !== undefined) input.disclaimer = body.disclaimer;
    if (body.isActive !== undefined) input.is_active = body.isActive;

    const updated = await updateTest(db, req.params.id, input);
    if (!updated) throw notFound('Test not found.');
    await writeAudit(db, req.user!, 'test.updated', 'lab_test', req.params.id, {
      fields: Object.keys(input),
    });
    ok(res, { test: await getTest(db, req.params.id) });
  }),
);

adminTestsRouter.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: testStatusSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await getTest(db, req.params.id);
    if (!existing) throw notFound('Test not found.');
    await setTestActive(db, req.params.id, req.body.isActive);
    await writeAudit(db, req.user!, 'test.status_changed', 'lab_test', req.params.id, {
      is_active: req.body.isActive,
    });
    ok(res, { test: await getTest(db, req.params.id) });
  }),
);

adminTestsRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await getTest(db, req.params.id);
    if (!existing) throw notFound('Test not found.');
    const usage = await testUsageCount(db, req.params.id);
    if (usage > 0) {
      throw conflict(
        `This test is included in ${usage} booking record${usage === 1 ? '' : 's'} and cannot be deleted. Disable it instead to keep booking history intact.`,
      );
    }
    await deleteTest(db, req.params.id);
    await writeAudit(db, req.user!, 'test.deleted', 'lab_test', req.params.id, {
      test_code: existing.test_code,
    });
    ok(res, { deleted: true });
  }),
);

adminTestsRouter.post(
  '/categories',
  validate({ body: createCategorySchema }),
  asyncHandler(async (req, res) => {
    const category = await createCategory(getDb(), {
      name: req.body.name,
      description: req.body.description,
      sortOrder: req.body.sortOrder,
      isActive: req.body.isActive,
    });
    await writeAudit(getDb(), req.user!, 'category.created', 'test_category', category.id, {});
    created(res, { category });
  }),
);

adminTestsRouter.patch(
  '/categories/:id',
  validate({ params: idParamSchema, body: updateCategorySchema }),
  asyncHandler(async (req, res) => {
    const category = await updateCategory(getDb(), req.params.id, {
      name: req.body.name,
      description: req.body.description === '' ? null : req.body.description,
      sortOrder: req.body.sortOrder,
      isActive: req.body.isActive,
    });
    if (!category) throw notFound('Category not found.');
    await writeAudit(getDb(), req.user!, 'category.updated', 'test_category', category.id, {});
    ok(res, { category });
  }),
);
