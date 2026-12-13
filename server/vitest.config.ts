import { defineConfig } from 'vitest/config';

/**
 * The API test suite runs against a fresh in-memory PGlite database so it does
 * not touch the developer's local `.data` directory or a real Supabase project.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    fileParallelism: false,
    hookTimeout: 120_000,
    testTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      AUTH_DEV_MODE: 'true',
      RATE_LIMIT_DISABLED: 'true',
      PGLITE_DIR: ':memory:',
      STORAGE_DIR: '.data/test-reports',
      ADMIN_EMAILS: 'admin@skylab.local',
      // Keep the test suite isolated even when the developer's root `.env`
      // points at a real Supabase project.
      DATABASE_URL: '',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      SUPABASE_PUBLISHABLE_KEY: '',
      SUPABASE_SECRET_KEY: '',
      APP_URL: 'http://localhost:5000',
      CLIENT_ORIGIN: 'http://localhost:5173',
      // Force a predictable "no AI provider" state for the graceful-degradation test.
      AI_API_KEY: '',
      AI_MODEL: '',
    },
  },
});
