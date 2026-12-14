import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './adapter';
import { runMigrations, truncateAll } from './migrate';
import { seedAll, ensureProfile } from './seed';
import { seedDemoAuthUsers } from './demo-users';
import { SCHEMA_SQL } from './schema';
import { PAYMENT_SCHEMA_SQL } from './schema';
import { POLICIES_SQL } from './policies';
import { logger } from '../lib/logger';
import { env } from '../config/env';

async function main(): Promise<void> {
  const command = (process.argv[2] ?? 'help').toLowerCase();
  const db = getDb();

  try {
    switch (command) {
      case 'migrate': {
        await runMigrations(db);
        logger.info('db', 'Migrations are up to date.');
        break;
      }
      case 'seed': {
        await runMigrations(db);
        const demo = !process.argv.includes('--no-demo');
        const forceDemo = process.argv.includes('--demo');
        // Supabase profiles reference auth.users, so the demo accounts have to
        // exist before seedAll writes the synthetic bookings and reports.
        if (forceDemo && env.isSupabaseDb) {
          await seedDemoAuthUsers();
        }
        await seedAll(db, { demo, forceDemo });
        break;
      }
      case 'demo-users': {
        if (!env.isSupabaseDb) {
          throw new Error('Demo auth users are only needed on Supabase; PGlite seeds profiles directly.');
        }
        await seedDemoAuthUsers();
        logger.info('db', 'Demo auth users are ready (password: demo123456).');
        break;
      }
      case 'reset': {
        if (env.isProduction) throw new Error('Refusing to reset data in production.');
        await runMigrations(db);
        await truncateAll(db);
        await seedAll(db, { demo: true });
        logger.info('db', 'Database reset with demonstration data.');
        break;
      }
      case 'create-admin': {
        const email = process.argv[3]?.trim().toLowerCase();
        if (!email || !email.includes('@')) {
          throw new Error('Usage: npm run db:seed -- create-admin <email> (or tsx src/db/cli.ts create-admin <email>)');
        }
        const fullName = process.argv[4]?.trim() || email.split('@')[0]!.replace(/[._-]+/g, ' ');
        await runMigrations(db);
        const existing = await db.query<{ id: string }>(
          'SELECT id FROM profiles WHERE lower(email) = $1 LIMIT 1',
          [email],
        );
        if (existing[0]) {
          await db.query("UPDATE profiles SET role = 'admin', is_active = true WHERE id = $1", [
            existing[0].id,
          ]);
          logger.info('db', `Administrator role granted to ${email}`, { id: existing[0].id });
          break;
        }
        if (env.isSupabaseDb) {
          throw new Error(
            `No profile exists for ${email}. Sign in once with Google (or set ADMIN_EMAILS and sign in), then run this command again.`,
          );
        }
        const identity = { id: crypto.randomUUID(), email, fullName };
        const profile = await ensureProfile(db, identity);
        await db.query("UPDATE profiles SET role = 'admin' WHERE id = $1", [profile.id]);
        logger.info('db', `Administrator provisioned for ${email}`, { id: profile.id });
        break;
      }
      case 'emit-sql': {
        const target = path.resolve(process.cwd(), '..', 'supabase', 'migrations');
        fs.mkdirSync(target, { recursive: true });
        const file = path.join(target, '20260101000000_init.sql');
        const header = `-- SkyLab database migration (generated from server/src/db/schema.ts and policies.ts)\n-- Apply with: supabase db push  OR  npm run db:migrate\n\n`;
        fs.writeFileSync(file, `${header}${SCHEMA_SQL}\n${PAYMENT_SCHEMA_SQL}\n${POLICIES_SQL}\n`);
        logger.info('db', `Wrote ${file}`);
        break;
      }
      case 'check': {
        await runMigrations(db);
        const tables = await db.query<{ table_name: string }>(
          "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
        );
        logger.info('db', 'Database check succeeded', { tables: tables.length });
        break;
      }
      default:
        console.log(`SkyLab database CLI
Usage: tsx src/db/cli.ts <command>

Commands:
  migrate             Apply SQL schema and (on Supabase) RLS policies
  seed                Migrate, then seed catalog, slots and demo data
  seed --no-demo      Migrate, then seed catalog, slots and admins only
  seed --demo         Same as seed, but also writes synthetic demo data on Supabase
  demo-users          Create the demo Supabase Auth accounts (password: demo123456)
  reset               (development) Wipe and reseed with demo data
  create-admin EMAIL  Provision an administrator profile for an email
  emit-sql            Regenerate supabase/migrations/20260101000000_init.sql
  check               Verify the schema is reachable`);
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  const message = (error as Error).message;
  logger.error('db', 'Database command failed', { message });
  if (message.toLowerCase().includes('pglite failed to initialize')) {
    logger.warn(
      'db',
      'The local embedded database is probably still open. Stop `npm run dev` (or any other API process) and run the command again. Set DATABASE_URL to use Supabase instead.',
    );
  }
  process.exitCode = 1;
});
