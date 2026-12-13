import { app } from './app';

/**
 * Vercel serverless entry point.
 *
 * The Express app already routes everything under `/api`, so a single
 * catch-all function serves the whole API. Vercel passes the original request
 * URL through, which keeps the Express router intact.
 */
export default app;
