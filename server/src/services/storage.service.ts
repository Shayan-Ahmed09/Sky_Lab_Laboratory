import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import { logger } from '../lib/logger';

export interface SignedUrlOptions {
  /** When set, the storage provider returns Content-Disposition: attachment with this file name. */
  download?: string;
}

export interface StorageService {
  readonly mode: 'supabase' | 'local';
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  /** Short-lived, unguessable URL. Ownership must be checked before calling. */
  signedUrl(key: string, expiresInSeconds?: number, options?: SignedUrlOptions): Promise<string>;
  readLocal(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

const LOCAL_SIGNING_TTL = 300;

function signLocalToken(key: string): string {
  const payload = Buffer.from(
    JSON.stringify({ key, exp: Math.floor(Date.now() / 1000) + LOCAL_SIGNING_TTL }),
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', `${env.devAuthSecret}:file`)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyLocalToken(token: string): { key: string } | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = crypto
    .createHmac('sha256', `${env.devAuthSecret}:file`)
    .update(payload)
    .digest('base64url');
  if (
    expected.length !== signature.length ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      key: string;
      exp: number;
    };
    if (!parsed.key || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { key: parsed.key };
  } catch {
    return null;
  }
}

class LocalStorage implements StorageService {
  readonly mode = 'local' as const;
  private root = path.resolve(process.cwd(), env.storageDir);
  private prefix: string;

  constructor(prefix = '') {
    this.prefix = prefix ? `${prefix.replace(/[^\w.-]+/g, '_')}/` : '';
  }

  private resolveKey(key: string): string {
    const target = path.resolve(this.root, `${this.prefix}${key}`);
    if (!target.startsWith(this.root + path.sep)) {
      throw new Error('Invalid storage key');
    }
    return target;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const target = this.resolveKey(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, data);
  }

  async signedUrl(key: string): Promise<string> {
    return `${env.appUrl}/api/files/${signLocalToken(`${this.prefix}${key}`)}`;
  }

  async readLocal(key: string): Promise<Buffer> {
    return fs.readFile(this.resolveKey(key));
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.resolveKey(key), { force: true });
  }
}

class SupabaseStorage implements StorageService {
  readonly mode = 'supabase' as const;
  private client: SupabaseClient;
  private bucket: string;
  private ensured = false;

  constructor(bucket = env.storageBucket) {
    this.client = createClient(env.supabaseUrl!, env.supabaseServiceKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    this.bucket = bucket;
  }

  private async ensureBucket(): Promise<void> {
    if (this.ensured) return;
    const { error } = await this.client.storage.createBucket(this.bucket, { public: false });
    if (error && !/already exists/i.test(error.message)) {
      logger.warn('storage', 'Could not verify private storage bucket', {
        bucket: this.bucket,
        message: error.message,
      });
    }
    this.ensured = true;
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    await this.ensureBucket();
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(key, data, { contentType, upsert: false });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  }

  async signedUrl(
    key: string,
    expiresInSeconds = 300,
    options?: SignedUrlOptions,
  ): Promise<string> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(key, expiresInSeconds, options?.download ? { download: options.download } : undefined);
    if (error || !data?.signedUrl) {
      throw new Error(`Could not create a download link: ${error?.message ?? 'unknown error'}`);
    }
    return data.signedUrl;
  }

  async readLocal(): Promise<Buffer> {
    throw new Error('Local file reads are not available when using Supabase Storage.');
  }

  async remove(key: string): Promise<void> {
    await this.client.storage.from(this.bucket).remove([key]);
  }
}

let storage: StorageService | null = null;
const scopedStorage = new Map<string, StorageService>();

/**
 * Resolve a storage backend. Reports use the default bucket; payment receipts
 * use `payment-receipts`. The two are always private and are only read through
 * server-issued, short-lived signed URLs.
 */
export function getStorage(bucket = env.storageBucket): StorageService {
  if (bucket === env.storageBucket) {
    if (!storage) {
      storage = env.storageMode === 'supabase' ? new SupabaseStorage(bucket) : new LocalStorage();
    }
    return storage;
  }
  const existing = scopedStorage.get(bucket);
  if (existing) return existing;
  const created =
    env.storageMode === 'supabase' ? new SupabaseStorage(bucket) : new LocalStorage(bucket);
  scopedStorage.set(bucket, created);
  return created;
}

export function getPaymentReceiptStorage(): StorageService {
  return getStorage(env.paymentReceiptBucket);
}
