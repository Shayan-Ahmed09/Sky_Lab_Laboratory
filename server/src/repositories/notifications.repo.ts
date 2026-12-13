import type { Queryable, Row } from '../db/adapter';

export async function createNotification(
  q: Queryable,
  input: {
    userId: string;
    type: string;
    title: string;
    message: string;
    entityType?: string | null;
    entityId?: string | null;
  },
): Promise<void> {
  await q.query(
    `INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [input.userId, input.type, input.title, input.message, input.entityType ?? null, input.entityId ?? null],
  );
}

export async function listNotifications(
  q: Queryable,
  userId: string,
  unreadOnly = false,
): Promise<Row[]> {
  return q.query<Row>(
    `SELECT id, type, title, message, entity_type, entity_id, is_read, created_at
     FROM notifications
     WHERE user_id = $1 ${unreadOnly ? 'AND is_read = false' : ''}
     ORDER BY created_at DESC LIMIT 100`,
    [userId],
  );
}

export async function unreadCount(q: Queryable, userId: string): Promise<number> {
  const rows = await q.query<Row>(
    'SELECT count(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = false',
    [userId],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function markNotificationRead(
  q: Queryable,
  userId: string,
  id: string,
): Promise<Row | null> {
  const rows = await q.query<Row>(
    `UPDATE notifications SET is_read = true
     WHERE id = $1 AND user_id = $2 RETURNING id, is_read`,
    [id, userId],
  );
  return rows[0] ?? null;
}

export async function markAllRead(q: Queryable, userId: string): Promise<void> {
  await q.query('UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false', [userId]);
}
