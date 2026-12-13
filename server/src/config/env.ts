import { z } from 'zod';
import './load-env';

const booleanish = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (value === undefined || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
  });

const csv = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  APP_NAME: z.string().default('SkyLab'),
  APP_TIMEZONE: z.string().default('Asia/Karachi'),
  APP_URL: z.string().optional(),

  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: booleanish,
  PGLITE_DIR: z.string().default('.data/pglite'),

  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  // New Supabase key names, accepted alongside the legacy aliases above.
  SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default('medical-reports'),

  AUTH_DEV_MODE: booleanish,
  DEV_AUTH_SECRET: z.string().default('skylab-local-development-secret'),
  ADMIN_EMAILS: csv,

  STORAGE_DIR: z.string().default('.data/reports'),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(50).default(10),

  AI_PROVIDER: z.string().default('openai-compatible'),
  AI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(45000),

  PAYMENT_MODE: z.enum(['manual', 'gateway']).default('manual'),
  EASYPAISA_RECEIVING_NUMBER: z.string().default('03113496516'),
  EASYPAISA_ACCOUNT_TITLE: z.string().default('SkyLab Diagnostics'),
  PAYMENT_CURRENCY: z.literal('PKR').default('PKR'),
  PAYMENT_REQUIRED: booleanish,
  HOME_COLLECTION_FEE_PKR: z.coerce.number().min(0).max(1_000_000).default(0),
  MAX_PAYMENT_RECEIPT_MB: z.coerce.number().positive().max(50).default(5),
  PAYMENT_RECEIPT_BUCKET: z.string().default('payment-receipts'),

  EASYPAISA_MERCHANT_ID: z.string().optional(),
  EASYPAISA_STORE_ID: z.string().optional(),
  EASYPAISA_USERNAME: z.string().optional(),
  EASYPAISA_PASSWORD: z.string().optional(),
  EASYPAISA_API_BASE_URL: z.string().optional(),
  EASYPAISA_CHECKOUT_URL: z.string().url().optional().or(z.literal('')),
  EASYPAISA_STATUS_URL: z.string().optional(),
  EASYPAISA_HASH_KEY: z.string().optional(),
  EASYPAISA_WEBHOOK_SECRET: z.string().optional(),

  RATE_LIMIT_DISABLED: booleanish,
});

export type Env = ReturnType<typeof buildEnv>;

function buildEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const messages = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    // eslint-disable-next-line no-console
    console.error(`\n[config] Invalid environment configuration:\n${messages}\n`);
    process.exit(1);
  }
  const raw = parsed.data;

  const supabaseUrl = raw.SUPABASE_URL || undefined;
  const supabaseAnonKey =
    raw.SUPABASE_ANON_KEY || raw.SUPABASE_PUBLISHABLE_KEY || undefined;
  const supabaseServiceKey =
    raw.SUPABASE_SERVICE_ROLE_KEY || raw.SUPABASE_SECRET_KEY || undefined;

  const authMode: 'supabase' | 'dev' =
    supabaseUrl && supabaseAnonKey ? 'supabase' : 'dev';
  const storageMode: 'supabase' | 'local' =
    supabaseUrl && supabaseServiceKey ? 'supabase' : 'local';
  const dbMode: 'postgres' | 'pglite' = raw.DATABASE_URL ? 'postgres' : 'pglite';

  const devAuthEnabled =
    authMode === 'dev' &&
    raw.NODE_ENV !== 'production' &&
    raw.AUTH_DEV_MODE !== false;

  const aiConfigured = Boolean(raw.AI_API_KEY && raw.AI_MODEL && raw.AI_BASE_URL);

  // The live gateway is only considered usable when an operator has supplied a
  // merchant-hosted checkout URL / status endpoint and a webhook secret. SkyLab
  // never invents provider endpoints; manual Easypaisa transfers always work.
  const paymentGatewayConfigured = Boolean(
    raw.EASYPAISA_CHECKOUT_URL &&
      raw.EASYPAISA_WEBHOOK_SECRET &&
      raw.EASYPAISA_CHECKOUT_URL.length > 8,
  );

  const config = {
    nodeEnv: raw.NODE_ENV,
    isProduction: raw.NODE_ENV === 'production',
    port: raw.PORT,
    clientOrigins: raw.CLIENT_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    appName: raw.APP_NAME,
    timezone: raw.APP_TIMEZONE,
    appUrl: raw.APP_URL || `http://localhost:${raw.PORT}`,

    dbUrl: raw.DATABASE_URL,
    databaseSsl: raw.DATABASE_SSL ?? Boolean(raw.DATABASE_URL && !/localhost|127\.0\.0\.1/.test(raw.DATABASE_URL)),
    pgliteDir: raw.PGLITE_DIR,
    dbMode,

    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
    storageBucket: raw.SUPABASE_STORAGE_BUCKET,
    authMode,
    devAuthEnabled,
    devAuthSecret: raw.DEV_AUTH_SECRET,
    adminEmails: raw.ADMIN_EMAILS,

    storageMode,
    storageDir: raw.STORAGE_DIR,
    maxUploadMb: raw.MAX_UPLOAD_MB,

    aiProvider: raw.AI_PROVIDER,
    aiBaseUrl: raw.AI_BASE_URL.replace(/\/+$/, ''),
    aiApiKey: raw.AI_API_KEY,
    aiModel: raw.AI_MODEL,
    aiTimeoutMs: raw.AI_TIMEOUT_MS,
    aiConfigured,

    paymentMode: raw.PAYMENT_MODE,
    paymentRequired: raw.PAYMENT_REQUIRED === true,
    homeCollectionFee: raw.HOME_COLLECTION_FEE_PKR,
    maxPaymentReceiptMb: raw.MAX_PAYMENT_RECEIPT_MB,
    paymentReceiptBucket: raw.PAYMENT_RECEIPT_BUCKET,
    easypaisaReceivingNumber: raw.EASYPAISA_RECEIVING_NUMBER.replace(/\s+/g, ''),
    easypaisaAccountTitle: raw.EASYPAISA_ACCOUNT_TITLE,
    easypaisaMerchantId: raw.EASYPAISA_MERCHANT_ID,
    easypaisaStoreId: raw.EASYPAISA_STORE_ID,
    easypaisaUsername: raw.EASYPAISA_USERNAME,
    easypaisaPassword: raw.EASYPAISA_PASSWORD,
    easypaisaApiBaseUrl: raw.EASYPAISA_API_BASE_URL,
    easypaisaCheckoutUrl: raw.EASYPAISA_CHECKOUT_URL || undefined,
    easypaisaStatusUrl: raw.EASYPAISA_STATUS_URL || undefined,
    easypaisaHashKey: raw.EASYPAISA_HASH_KEY,
    easypaisaWebhookSecret: raw.EASYPAISA_WEBHOOK_SECRET,
    paymentGatewayConfigured,
    paymentCurrency: raw.PAYMENT_CURRENCY,

    rateLimitDisabled: raw.RATE_LIMIT_DISABLED === true,
    isSupabaseDb: Boolean(supabaseUrl && raw.DATABASE_URL),
  };

  // Fail fast with helpful messages rather than crashing mid-request.
  const fatal: string[] = [];
  if (config.isProduction) {
    if (config.authMode === 'dev') {
      fatal.push('SUPABASE_URL and SUPABASE_ANON_KEY are required in production (dev auth is disabled).');
    }
    if (!config.supabaseServiceKey) {
      fatal.push('SUPABASE_SERVICE_ROLE_KEY is required in production.');
    }
    if (config.dbMode === 'pglite') {
      fatal.push('DATABASE_URL (Supabase Postgres) is required in production.');
    }
  }
  if (config.authMode === 'supabase' && !config.supabaseServiceKey) {
    fatal.push('SUPABASE_SERVICE_ROLE_KEY is required when Supabase Auth is enabled.');
  }
  if (config.storageMode === 'supabase' && !config.supabaseServiceKey) {
    fatal.push('SUPABASE_SERVICE_ROLE_KEY is required for Supabase Storage.');
  }
  if (config.aiApiKey && !config.aiModel) {
    fatal.push('AI_MODEL is required when AI_API_KEY is set.');
  }
  if (fatal.length) {
    // eslint-disable-next-line no-console
    console.error(`\n[config] SkyLab cannot start:\n${fatal.map((line) => `  - ${line}`).join('\n')}\n`);
    process.exit(1);
  }

  return config;
}

export const env = buildEnv();

/** Safe subset of config that can be exposed to the browser. */
export function publicConfig() {
  return {
    appName: env.appName,
    timezone: env.timezone,
    authMode: env.authMode,
    storageMode: env.storageMode,
    demoMode: env.nodeEnv !== 'production',
    aiEnabled: env.aiConfigured,
    maxUploadMb: env.maxUploadMb,
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.authMode === 'supabase' ? env.supabaseAnonKey : undefined,
    payment: {
      gatewayConfigured: env.paymentGatewayConfigured,
      currency: env.paymentCurrency,
    },
  };
}
