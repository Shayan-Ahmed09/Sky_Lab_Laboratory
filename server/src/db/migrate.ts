import { env } from '../config/env';
import { getDb, type Db, type Queryable } from './adapter';
import { PAYMENT_SCHEMA_SQL, PAYMENT_SCHEMA_VERSION, SCHEMA_SQL, SCHEMA_VERSION } from './schema';
import { POLICIES_SQL } from './policies';
import { logger } from '../lib/logger';

const POLICY_VERSION = '20260101000003_policies';

async function ensureMigrationTable(q: Queryable): Promise<void> {
  await q.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function isApplied(q: Queryable, version: string): Promise<boolean> {
  const rows = await q.query<{ version: string }>(
    'SELECT version FROM schema_migrations WHERE version = $1',
    [version],
  );
  return rows.length > 0;
}

async function markApplied(q: Queryable, version: string): Promise<void> {
  await q.query(
    'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
    [version],
  );
}

export async function runMigrations(db: Db = getDb()): Promise<void> {
  await ensureMigrationTable(db);
  if (!(await isApplied(db, SCHEMA_VERSION))) {
    logger.info('db', `Applying schema ${SCHEMA_VERSION}`);
    await db.exec(SCHEMA_SQL);
    await markApplied(db, SCHEMA_VERSION);
  }

  if (!(await isApplied(db, PAYMENT_SCHEMA_VERSION))) {
    logger.info('db', `Applying payments schema ${PAYMENT_SCHEMA_VERSION}`);
    await db.exec(PAYMENT_SCHEMA_SQL);
    await markApplied(db, PAYMENT_SCHEMA_VERSION);
  }

  // RLS/storage policies only make sense on Supabase (auth schema + storage).
  const shouldApplyPolicies = env.isSupabaseDb || Boolean(env.supabaseUrl && env.dbUrl);
  if (shouldApplyPolicies && !(await isApplied(db, POLICY_VERSION))) {
    try {
      await db.exec(POLICIES_SQL);
      await markApplied(db, POLICY_VERSION);
      logger.info('db', 'Applied Supabase RLS and storage policies');
    } catch (error) {
      logger.warn('db', 'Could not apply Supabase policies automatically. Apply supabase/ migration manually.', {
        message: (error as Error).message,
      });
    }
  }
}

/** Destructive helper used by automated tests and `db:reset` in development. */
export async function truncateAll(db: Db = getDb()): Promise<void> {
  const tables = [
    'payment_gateway_events',
    'payment_events',
    'payments',
    'audit_logs',
    'notifications',
    'report_result_items',
    'reports',
    'booking_status_history',
    'booking_tests',
    'bookings',
    'collection_slots',
    'lab_tests',
    'test_categories',
    'patient_details',
    'app_settings',
    'profiles',
  ];
  for (const table of tables) {
    await db.query(`DELETE FROM ${table}`);
  }
}
