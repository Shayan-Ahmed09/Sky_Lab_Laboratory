import type { NextFunction, Request, Response } from 'express';
import { logger } from '../lib/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  res.on('finish', () => {
    // Do not log query strings or bodies: they may contain patient data.
    logger.debug('http', `${req.method} ${req.path}`, {
      status: res.statusCode,
      durationMs: Date.now() - started,
    });
  });
  next();
}
