import type { Queryable, Row } from '../db/adapter';
import { addDays, dayOfWeek, todayInAppTz } from '../lib/time';
import { getSettings, type SlotWindow } from './settings.repo';

export async function listSlots(
  q: Queryable,
  options: { from: string; to: string; includeDisabled?: boolean; onlyAvailable?: boolean },
): Promise<Row[]> {
  const params: unknown[] = [options.from, options.to];
  let where = 's.slot_date BETWEEN $1::date AND $2::date';
  if (!options.includeDisabled) where += ' AND s.is_enabled = true';
  if (options.onlyAvailable) where += ' AND s.capacity > COALESCE(booked.count, 0)';

  const rows = await q.query<Row>(
    `SELECT s.id, to_char(s.slot_date, 'YYYY-MM-DD') AS slot_date,
            to_char(s.start_time, 'HH24:MI') AS start_time,
            to_char(s.end_time, 'HH24:MI') AS end_time,
            s.label, s.capacity, s.is_enabled,
            COALESCE(booked.count, 0)::int AS booked
     FROM collection_slots s
     LEFT JOIN LATERAL (
       SELECT count(*)::int AS count FROM bookings b
       WHERE b.slot_id = s.id AND b.status NOT IN ('rejected', 'cancelled')
     ) booked ON true
     WHERE ${where}
     ORDER BY s.slot_date, s.start_time`,
    params,
  );
  return rows.map((row) => ({ ...row, available: Math.max(0, Number(row.capacity) - Number(row.booked)) }));
}

export async function groupAvailability(
  q: Queryable,
  options: { days: number; from?: string },
): Promise<Array<{ date: string; slots: Row[] }>> {
  const today = todayInAppTz();
  const from = options.from && options.from >= today ? options.from : today;
  const to = addDays(from, Math.max(1, Math.min(options.days, 60)) - 1);
  const [settings, slots] = await Promise.all([
    getSettings(q),
    listSlots(q, { from, to, onlyAvailable: true, includeDisabled: false }),
  ]);
  const grouped = new Map<string, Row[]>();
  for (const slot of slots) {
    const list = grouped.get(slot.slot_date) ?? [];
    list.push(slot);
    grouped.set(slot.slot_date, list);
  }
  return [...grouped.entries()].map(([date, daySlots]) => ({
    date,
    isClosed: settings.closedWeekdays.includes(dayOfWeek(date)),
    slots: daySlots,
  }));
}

export async function getSlot(q: Queryable, id: string, forUpdate = false): Promise<Row | null> {
  const rows = await q.query<Row>(
    `SELECT id, to_char(slot_date, 'YYYY-MM-DD') AS slot_date,
            to_char(start_time, 'HH24:MI') AS start_time,
            to_char(end_time, 'HH24:MI') AS end_time,
            label, capacity, is_enabled
     FROM collection_slots WHERE id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`,
    [id],
  );
  return rows[0] ?? null;
}

export async function countActiveBookings(q: Queryable, slotId: string): Promise<number> {
  const rows = await q.query<Row>(
    `SELECT count(*)::int AS count FROM bookings
     WHERE slot_id = $1 AND status NOT IN ('rejected', 'cancelled')`,
    [slotId],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function createSlot(
  q: Queryable,
  input: { slot_date: string; start_time: string; end_time: string; label: string; capacity: number; is_enabled?: boolean },
): Promise<Row> {
  const rows = await q.query<Row>(
    `INSERT INTO collection_slots (slot_date, start_time, end_time, label, capacity, is_enabled)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id`,
    [
      input.slot_date,
      input.start_time,
      input.end_time,
      input.label,
      input.capacity,
      input.is_enabled ?? true,
    ],
  );
  return (await getSlot(q, rows[0]!.id))!;
}

export async function updateSlot(
  q: Queryable,
  id: string,
  input: { label?: string; capacity?: number; is_enabled?: boolean },
): Promise<Row | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.label !== undefined) {
    params.push(input.label);
    sets.push(`label = $${params.length}`);
  }
  if (input.capacity !== undefined) {
    params.push(input.capacity);
    sets.push(`capacity = $${params.length}`);
  }
  if (input.is_enabled !== undefined) {
    params.push(input.is_enabled);
    sets.push(`is_enabled = $${params.length}`);
  }
  if (!sets.length) return getSlot(q, id);
  params.push(id);
  const rows = await q.query<Row>(
    `UPDATE collection_slots SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`,
    params,
  );
  if (!rows[0]) return null;
  return getSlot(q, id);
}

export async function deleteSlot(q: Queryable, id: string): Promise<void> {
  await q.query('DELETE FROM collection_slots WHERE id = $1', [id]);
}

export async function slotBookingCount(q: Queryable, id: string): Promise<number> {
  const rows = await q.query<Row>('SELECT count(*)::int AS count FROM bookings WHERE slot_id = $1', [id]);
  return Number(rows[0]?.count ?? 0);
}

export async function generateSlots(
  q: Queryable,
  input: { from: string; to: string; windows?: SlotWindow[]; overwriteLabels?: boolean },
): Promise<{ created: number; updated: number }> {
  const settings = await getSettings(q);
  const windows = input.windows ?? settings.slotWindows;
  let created = 0;
  let updated = 0;
  let date = input.from;
  let guard = 0;
  while (date <= input.to && guard < 400) {
    guard += 1;
    if (!settings.closedWeekdays.includes(dayOfWeek(date)) || input.windows) {
      for (const window of windows) {
        const existing = await q.query<Row>(
          'SELECT id FROM collection_slots WHERE slot_date = $1 AND start_time = $2 AND end_time = $3',
          [date, `${window.start}:00`, `${window.end}:00`],
        );
        if (existing[0]) {
          if (input.overwriteLabels) {
            await q.query('UPDATE collection_slots SET label = $1 WHERE id = $2', [window.label, existing[0].id]);
            updated += 1;
          }
          continue;
        }
        await q.query(
          `INSERT INTO collection_slots (slot_date, start_time, end_time, label, capacity, is_enabled)
           VALUES ($1,$2,$3,$4,$5,true)
           ON CONFLICT (slot_date, start_time, end_time) DO NOTHING`,
          [date, `${window.start}:00`, `${window.end}:00`, window.label, window.capacity],
        );
        created += 1;
      }
    }
    date = addDays(date, 1);
  }
  return { created, updated };
}

export async function setDateEnabled(
  q: Queryable,
  date: string,
  enabled: boolean,
): Promise<number> {
  const rows = await q.query<Row>(
    'UPDATE collection_slots SET is_enabled = $1 WHERE slot_date = $2 RETURNING id',
    [enabled, date],
  );
  return rows.length;
}

export async function slotExistsForDate(q: Queryable, slotId: string): Promise<Row | null> {
  return getSlot(q, slotId);
}
