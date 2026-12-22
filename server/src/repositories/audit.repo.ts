import type { Queryable, Row } from '../db/adapter';

export async function writeAudit(
  q: Queryable,
  actor: { id: string; email?: string | null; role: string } | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await q.query(
    `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      actor?.id ?? null,
      actor?.email ?? null,
      actor?.role ?? null,
      action,
      entityType,
      entityId,
      JSON.stringify(metadata),
    ],
  );
}

export async function listAuditLogs(
  q: Queryable,
  options: { search?: string; action?: string; entityType?: string; limit: number; offset: number },
): Promise<{ items: Row[]; total: number }> {
  const params: unknown[] = [];
  const conditions: string[] = [];
  if (options.search) {
    params.push(`%${options.search.toLowerCase()}%`);
    conditions.push(
      `(lower(actor_email) LIKE $${params.length} OR lower(action) LIKE $${params.length} OR lower(entity_id) LIKE $${params.length})`,
    );
  }
  if (options.action) {
    params.push(`${options.action}%`);
    conditions.push(`action LIKE $${params.length}`);
  }
  if (options.entityType) {
    params.push(options.entityType);
    conditions.push(`entity_type = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await q.query<Row>(
    `SELECT id, actor_id, actor_email, actor_role, action, entity_type, entity_id, metadata, created_at,
            count(*) OVER()::int AS __total
     FROM audit_logs ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, options.limit, options.offset],
  );
  let total = rows[0]?.__total ?? 0;
  if (!rows.length && options.offset > 0) {
    const countRows = await q.query<Row>(`SELECT count(*)::int AS total FROM audit_logs ${where}`, params);
    total = countRows[0]?.total ?? 0;
  }
  const items = rows.map(({ __total: _total, ...entry }) => entry);
  return { items, total };
}
