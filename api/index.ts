import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from '../server/src/app';

/**
 * Vercel serverless entry point.
 *
 * The Express application already exposes every route under `/api`, so a
 * single catch-all function is enough for the whole SkyLab API. Vercel passes
 * the original request URL through, which keeps the Express router intact.
 */
export default function handler(req: IncomingMessage, res: ServerResponse): void {
  // Express mutates the response object it receives; Vercel's types are close
  // enough that a narrow cast is safe here.
  app(req as never, res as never);
}
