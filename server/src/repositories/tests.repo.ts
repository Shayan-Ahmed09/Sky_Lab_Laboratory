import type { Queryable, Row } from '../db/adapter';

export type TestFilters = {
  search?: string;
  category?: string;
  sampleType?: string;
  activeOnly?: boolean;
  limit?: number;
  offset?: number;
};

export async function listTests(q: Queryable, filters: TestFilters = {}): Promise<Row[]> {
  const params: unknown[] = [];
  const conditions: string[] = [];
  if (filters.activeOnly) conditions.push('t.is_active = true');
  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    conditions.push(`(lower(t.name) LIKE $${params.length} OR lower(t.test_code) LIKE $${params.length})`);
  }
  if (filters.category) {
    params.push(filters.category.toLowerCase());
    conditions.push(`(lower(c.slug) = $${params.length} OR c.id::text = $${params.length})`);
  }
  if (filters.sampleType) {
    params.push(filters.sampleType.toLowerCase());
    conditions.push(`lower(t.sample_type) = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(filters.limit ?? 100, 200);
  const offset = filters.offset ?? 0;
  return q.query<Row>(
    `SELECT t.id, t.test_code, t.name, t.description, t.purpose, t.sample_type,
            t.preparation_instructions, t.fasting_required, t.fasting_hours::float8 AS fasting_hours,
            t.turnaround_hours, t.price::float8 AS price, t.disclaimer, t.is_active,
            t.created_at, t.updated_at,
            c.id AS category_id, c.name AS category_name, c.slug AS category_slug
     FROM lab_tests t JOIN test_categories c ON c.id = t.category_id
     ${where}
     ORDER BY t.is_active DESC, c.sort_order, t.name
     LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
}

export async function getTest(q: Queryable, id: string, activeOnly = false): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT t.id, t.test_code, t.name, t.description, t.purpose, t.sample_type,
            t.preparation_instructions, t.fasting_required, t.fasting_hours::float8 AS fasting_hours,
            t.turnaround_hours, t.price::float8 AS price, t.disclaimer, t.is_active,
            t.created_at, t.updated_at,
            c.id AS category_id, c.name AS category_name, c.slug AS category_slug
     FROM lab_tests t JOIN test_categories c ON c.id = t.category_id
     WHERE t.id = $1 ${activeOnly ? 'AND t.is_active = true' : ''}`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listCategories(q: Queryable, includeInactive = false): Promise<Row[]> {
  return q.query<Row>(
    `SELECT c.id, c.name, c.slug, c.description, c.is_active, c.sort_order,
            count(t.id) FILTER (WHERE t.is_active)::int AS test_count
     FROM test_categories c
     LEFT JOIN lab_tests t ON t.category_id = c.id
     ${includeInactive ? '' : 'WHERE c.is_active = true'}
     GROUP BY c.id
     ORDER BY c.sort_order, c.name`,
  );
}

export async function getTestByIds(q: Queryable, ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  return q.query<Row>(
    `SELECT t.*, c.name AS category_name
     FROM lab_tests t JOIN test_categories c ON c.id = t.category_id
     WHERE t.id = ANY($1::uuid[])`,
    [ids],
  );
}

export type TestInput = {
  test_code: string;
  name: string;
  category_id: string;
  description: string;
  purpose?: string | null;
  sample_type: string;
  preparation_instructions?: string | null;
  fasting_required: boolean;
  fasting_hours?: number | null;
  turnaround_hours: number;
  price?: number | null;
  disclaimer?: string | null;
  is_active?: boolean;
};

export async function createTest(q: Queryable, input: TestInput, actorId: string): Promise<Row> {
  const rows = await q.query<Row>(
    `INSERT INTO lab_tests
      (test_code, name, category_id, description, purpose, sample_type, preparation_instructions,
       fasting_required, fasting_hours, turnaround_hours, price, disclaimer, is_active, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING *`,
    [
      input.test_code.trim().toUpperCase(),
      input.name.trim(),
      input.category_id,
      input.description.trim(),
      input.purpose?.trim() || null,
      input.sample_type.trim(),
      input.preparation_instructions?.trim() || null,
      input.fasting_required,
      input.fasting_required ? input.fasting_hours ?? null : null,
      input.turnaround_hours,
      input.price ?? null,
      input.disclaimer?.trim() || null,
      input.is_active ?? true,
      actorId,
    ],
  );
  return rows[0]!;
}

export async function updateTest(q: Queryable, id: string, input: Partial<TestInput>): Promise<Row | null> {
  const allowed: Array<[keyof TestInput, string]> = [
    ['test_code', 'test_code'],
    ['name', 'name'],
    ['category_id', 'category_id'],
    ['description', 'description'],
    ['purpose', 'purpose'],
    ['sample_type', 'sample_type'],
    ['preparation_instructions', 'preparation_instructions'],
    ['fasting_required', 'fasting_required'],
    ['fasting_hours', 'fasting_hours'],
    ['turnaround_hours', 'turnaround_hours'],
    ['price', 'price'],
    ['disclaimer', 'disclaimer'],
    ['is_active', 'is_active'],
  ];
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, column] of allowed) {
    if (input[key] !== undefined) {
      params.push(input[key]);
      sets.push(`${column} = $${params.length}`);
    }
  }
  if (!sets.length) return getTest(q, id);
  if (input.fasting_required === false) {
    sets.push('fasting_hours = NULL');
  }
  params.push(id);
  const rows = await q.query<Row>(
    `UPDATE lab_tests SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  return rows[0] ?? null;
}

export async function setTestActive(q: Queryable, id: string, active: boolean): Promise<Row | null> {
  const rows = await q.query<Row>('UPDATE lab_tests SET is_active = $1 WHERE id = $2 RETURNING *', [
    active,
    id,
  ]);
  return rows[0] ?? null;
}

export async function testUsageCount(q: Queryable, id: string): Promise<number> {
  const rows = await q.query<Row>(
    'SELECT count(*)::int AS count FROM booking_tests WHERE test_id = $1',
    [id],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function deleteTest(q: Queryable, id: string): Promise<boolean> {
  const rows = await q.query<Row>('DELETE FROM lab_tests WHERE id = $1 RETURNING id', [id]);
  return Boolean(rows[0]);
}

export async function categoryExists(q: Queryable, id: string): Promise<boolean> {
  const rows = await q.query<Row>('SELECT id FROM test_categories WHERE id = $1', [id]);
  return Boolean(rows[0]);
}

export async function testCodeExists(q: Queryable, code: string, excludeId?: string): Promise<boolean> {
  const rows = await q.query<Row>('SELECT id FROM lab_tests WHERE upper(test_code) = upper($1) AND ($2::uuid IS NULL OR id <> $2)', [
    code,
    excludeId ?? null,
  ]);
  return Boolean(rows[0]);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export async function createCategory(
  q: Queryable,
  input: { name: string; description?: string; sortOrder?: number; isActive?: boolean },
): Promise<Row> {
  const base = slugify(input.name) || 'category';
  let slug = base;
  let suffix = 1;
  while ((await q.query<Row>('SELECT id FROM test_categories WHERE slug = $1', [slug])).length) {
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
  const rows = await q.query<Row>(
    `INSERT INTO test_categories (name, slug, description, sort_order, is_active)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [input.name.trim(), slug, input.description?.trim() || null, input.sortOrder ?? 100, input.isActive ?? true],
  );
  return rows[0]!;
}

export async function updateCategory(
  q: Queryable,
  id: string,
  input: { name?: string; description?: string | null; sortOrder?: number; isActive?: boolean },
): Promise<Row | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) {
    params.push(input.name.trim());
    sets.push(`name = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description);
    sets.push(`description = $${params.length}`);
  }
  if (input.sortOrder !== undefined) {
    params.push(input.sortOrder);
    sets.push(`sort_order = $${params.length}`);
  }
  if (input.isActive !== undefined) {
    params.push(input.isActive);
    sets.push(`is_active = $${params.length}`);
  }
  if (!sets.length) {
    const rows = await q.query<Row>('SELECT * FROM test_categories WHERE id = $1', [id]);
    return rows[0] ?? null;
  }
  params.push(id);
  const rows = await q.query<Row>(
    `UPDATE test_categories SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  return rows[0] ?? null;
}
