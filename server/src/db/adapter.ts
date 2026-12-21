import { Pool, type PoolClient } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';

export type Row = Record<string, any>;

export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  mode: 'pglite' | 'postgres';
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function isPoolerBusy(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string } | undefined;
  return candidate?.code === 'XX000' && /max clients reached/i.test(candidate?.message ?? '');
}

async function withPoolerRetry<T>(task: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (!isPoolerBusy(error) || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
  throw lastError;
}

class PostgresDb implements Db {
  mode = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string, useSsl: boolean) {
    // Serverless functions scale horizontally, while Supabase's session pooler
    // caps clients per project. Keep each instance small and release idle
    // connections quickly so concurrent invocations do not exhaust the pool.
    const serverless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const configuredMax = Number(process.env.PG_POOL_MAX ?? (serverless ? 2 : 10));
    const max = Number.isFinite(configuredMax) && configuredMax > 0 ? Math.floor(configuredMax) : serverless ? 2 : 10;
    this.pool = new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max,
      idleTimeoutMillis: serverless ? 5000 : 10000,
      connectionTimeoutMillis: 15000,
    });
  }

  async query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await withPoolerRetry(() => this.pool.query(sql, params));
    return result.rows as T[];
  }

  async exec(sql: string): Promise<void> {
    await withPoolerRetry(() => this.pool.query(sql));
  }

  async transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    const client: PoolClient = await withPoolerRetry(() => this.pool.connect());
    try {
      await client.query('BEGIN');
      const q: Queryable = {
        query: async <R = Row>(sql: string, params: unknown[] = []) => {
          const result = await client.query(sql, params);
          return result.rows as R[];
        },
      };
      const value = await fn(q);
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Embedded Postgres (WASM) used when DATABASE_URL is not configured.
 * All operations are serialized on a single session, which makes the local
 * transaction wrapper safe for concurrent booking attempts.
 */
class LocalDb implements Db {
  mode = 'pglite' as const;
  private engine: PGlite;
  private tail: Promise<unknown> = Promise.resolve();

  constructor(dataDir?: string) {
    if (dataDir && dataDir !== ':memory:') {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.engine = new PGlite(dataDir && dataDir !== ':memory:' ? dataDir : undefined);
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task, task);
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.enqueue(async () => {
      const result = await this.engine.query(sql, params);
      return result.rows as T[];
    });
  }

  async exec(sql: string): Promise<void> {
    await this.enqueue(() => this.engine.exec(sql));
  }

  transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      await this.engine.exec('BEGIN');
      try {
        const q: Queryable = {
          query: async <R = Row>(sql: string, params: unknown[] = []) => {
            const result = await this.engine.query(sql, params);
            return result.rows as R[];
          },
        };
        const value = await fn(q);
        await this.engine.exec('COMMIT');
        return value;
      } catch (error) {
        await this.engine.exec('ROLLBACK').catch(() => undefined);
        throw error;
      }
    });
  }

  async close(): Promise<void> {
    await this.engine.close();
  }
}

export function createDb(options?: { dataDir?: string; connectionString?: string; ssl?: boolean }): Db {
  const connectionString = options?.connectionString ?? env.dbUrl;
  if (connectionString) {
    return new PostgresDb(connectionString, options?.ssl ?? env.databaseSsl);
  }
  const dataDir = options?.dataDir ?? env.pgliteDir;
  return new LocalDb(dataDir);
}

let instance: Db | null = null;

export function getDb(): Db {
  if (!instance) instance = createDb();
  return instance;
}

/** Test-only escape hatch to swap in a fresh in-memory database. */
export function setDbForTests(db: Db | null): void {
  instance = db;
}
