// Vercel serverless entry point (native ESM).
//
// The server is prebuilt by `npm run build -w server` (tsup), which keeps
// dependencies external and the bundle inside `server/dist`. Vercel then traces
// those imports into the function.
export { default } from '../server/dist/vercel.js';
