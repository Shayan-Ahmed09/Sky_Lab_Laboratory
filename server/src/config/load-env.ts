import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';

/**
 * Load environment variables from the nearest `.env` file.
 * Supports both a root-level `.env` (recommended) and `server/.env`.
 * Values already present in `process.env` always win, except for the
 * server-local file which is loaded last with override enabled.
 */
function findEnvFiles(): string[] {
  const cwd = process.cwd();
  const candidates = [
    path.resolve(cwd, '.env'),
    path.resolve(cwd, '..', '.env'),
  ];
  return candidates.filter((file) => fs.existsSync(file));
}

for (const file of findEnvFiles()) {
  dotenv.config({ path: file });
}
// A server-local .env is the most specific and may override the root file.
const localEnv = path.resolve(process.cwd(), '.env');
if (fs.existsSync(localEnv)) dotenv.config({ path: localEnv, override: true });
