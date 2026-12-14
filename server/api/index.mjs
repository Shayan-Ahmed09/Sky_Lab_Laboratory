// Vercel serverless entry point for the API-only `server` project.
// The project root is `server`, so this file lives at `api/index.mjs`.
// The bundle is produced by `npm run build` (tsup) into `dist/vercel.js`.
export { default } from '../dist/vercel.js';
