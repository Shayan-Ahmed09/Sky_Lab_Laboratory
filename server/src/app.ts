import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { env, publicConfig } from './config/env';
import { apiLimiter } from './middleware/rate-limit';
import { requestLogger } from './middleware/request-logger';
import { errorHandler, notFoundHandler, ok } from './lib/http';
import { apiRouter } from './routes';
import { getDb } from './db/adapter';
import { AppError } from './lib/errors';
import { enabledAuthProviders } from './services/auth.service';

export const app = express();

// Vercel gives every project and preview deployment its own hostname
// (`skylab-lime.vercel.app`, `client-<hash>-….vercel.app`, …). Those hostnames
// are generated per deployment, so they cannot all be listed in CLIENT_ORIGIN.
// Accept the project aliases/previews while still rejecting unknown origins.
const vercelOriginPattern = /^https:\/\/(?:skylab|client|server)-[a-z0-9-]+\.vercel\.app$/i;
const localOriginPattern = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

function isAllowedOrigin(origin: string): boolean {
  return (
    env.clientOrigins.includes(origin) ||
    vercelOriginPattern.test(origin) ||
    localOriginPattern.test(origin)
  );
}

if (env.isProduction) app.set('trust proxy', 1);

app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  }),
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || isAllowedOrigin(origin)) return callback(null, true);
      callback(new AppError(403, 'CORS_DENIED', 'This origin is not allowed to call the SkyLab API.'));
    },
    credentials: false,
    exposedHeaders: ['Content-Disposition'],
  }),
);
// Provider callbacks must be HMAC-verified over the exact raw bytes. Parsing
// this path first keeps the signature check meaningful; the JSON parser below
// then skips the already-read body.
app.use(
  '/api/payments/webhook',
  express.raw({ type: ['application/json', 'application/*+json'], limit: '256kb' }),
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(requestLogger);

app.get('/api/health', async (_req, res) => {
  let dbOk = true;
  try {
    await getDb().query('SELECT 1 AS ok');
  } catch {
    dbOk = false;
  }
  ok(res, {
    status: dbOk ? 'ok' : 'degraded',
    app: env.appName,
    time: new Date().toISOString(),
    database: env.dbMode,
    auth: env.authMode,
    storage: env.storageMode,
  });
});

app.get('/api/config', async (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=300');
  ok(res, {
    ...publicConfig(),
    authProviders: await enabledAuthProviders(),
  });
});

app.use('/api', apiLimiter, apiRouter);
app.use('/api', notFoundHandler);

// Single-server deployment: serve the built Vite client when it exists.
const clientDist = path.resolve(process.cwd(), '..', 'client', 'dist');
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);
