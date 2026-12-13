import { app } from './app';
import { env } from './config/env';
import { getDb } from './db/adapter';
import { runMigrations } from './db/migrate';
import { seedAll } from './db/seed';
import { logger } from './lib/logger';

async function start(): Promise<void> {
  const db = getDb();
  await runMigrations(db);

  // Zero-configuration local development: keep the demo database and rolling
  // collection slots ready. Production never receives demo data automatically.
  if (!env.isProduction && env.dbMode === 'pglite') {
    await seedAll(db, { demo: true });
  }

  if (env.authMode === 'supabase' && env.dbMode === 'pglite') {
    logger.warn(
      'server',
      'Supabase Auth/Storage are configured but DATABASE_URL is empty; application data is still in local PGlite. Add the Supabase database connection string to finish the setup.',
    );
  }

  const server = app.listen(env.port, () => {
    logger.info('server', `SkyLab API listening on http://localhost:${env.port}`, {
      database: env.dbMode,
      auth: env.authMode,
      storage: env.storageMode,
      ai: env.aiConfigured ? `${env.aiProvider}/${env.aiModel}` : 'disabled',
      timezone: env.timezone,
    });
    if (env.devAuthEnabled) {
      console.log(`
  SkyLab local development mode
  -----------------------------
  Patient demo:  shayan@example.com
  Patient demo:  ahmed@example.com
  Admin demo:    admin@skylab.local
  Sign in from the SkyLab login page (no password in local mode).
  AI: ${env.aiConfigured ? 'configured' : 'not configured (reports can still be published without AI)'}
`);
    }
  });

  const shutdown = async (signal: string) => {
    logger.info('server', `Received ${signal}, shutting down`);
    server.close(async () => {
      await db.close().catch(() => undefined);
      process.exit(0);
    });
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

start().catch((error) => {
  logger.error('server', 'SkyLab failed to start', { message: (error as Error).message });
  process.exit(1);
});
