# Deployment (Vercel + Supabase)

SkyLab runs as a single **Vercel** project:

| Layer | Host | Notes |
| --- | --- | --- |
| SPA | Vercel static output (`client/dist`) | Built by `npm run build -w client` |
| API | Vercel serverless function (`api/index.mjs`) | Wraps the Express app from `server/dist/vercel.js` |
| Database | Supabase Postgres | Transaction pooler connection string in `DATABASE_URL` |
| Auth | Supabase Auth | Email/password and (optionally) Google |
| Files | Supabase Storage | Private `medical-reports` and `payment-receipts` buckets |

Live production URL: <https://skylab-lime.vercel.app>

## How the serverless build works

`vercel.json` sets:

- `installCommand`: `npm install --include=dev` — the production build still needs Vite/TypeScript.
- `buildCommand`: `npm run build` — builds the server with tsup (ESM) and the client with Vite.
- `outputDirectory`: `client/dist`.
- `rewrites`: `/api/*` → the function, everything else → `index.html` (SPA routing).
- `functions`: the API function runs on Node with 1 GB memory and a 30 s limit.

`api/index.mjs` is native ESM and re-exports the prebuilt Express app:

```js
export { default } from '../server/dist/vercel.js';
```

CommonJS output would fail with `ERR_REQUIRE_ESM`, which is why the function is `.mjs` and the server bundle is produced by tsup.

## Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** (Production):

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Supabase **Transaction pooler** URI (`...pooler.supabase.com:6543/postgres`). Do not use the session pooler (`5432`) on serverless — it caps clients at 15. |
| `PG_POOL_MAX` | Optional. Max connections per serverless instance (default `2` on Vercel). |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Publishable key (also used by the browser) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret.** Server only. |
| `SUPABASE_STORAGE_BUCKET` | `medical-reports` |
| `ADMIN_EMAILS` | Comma-separated admin bootstrap emails |
| `APP_NAME`, `APP_TIMEZONE` | Branding and scheduling timezone |
| `APP_URL`, `CLIENT_ORIGIN` | Public deployment URL (CORS allow-list) |
| `PAYMENT_*`, `EASYPAISA_*` | Manual/payment-gateway configuration |

`VITE_API_BASE_URL` is optional; the client defaults to `/api` on the same origin.

## Single project vs. split projects

The recommended setup is the single `skylab` project: it serves the SPA and the API from one domain, so no CORS or API base URL configuration is needed.

The repository also supports the split layout (separate `client` and `server` Vercel projects):

| Setting | `client` project | `server` project |
| --- | --- | --- |
| Root Directory | `client` | `server` |
| Framework | Vite | None (`server/vercel.json`) |
| Build Command | `npm run build` | `npm run build` (tsup) |
| Output Directory | `dist` | `public` |
| Function | — | `server/api/index.mjs` → `server/dist/vercel.js` |
| API path | — | `/api/*` (see `server/vercel.json` rewrites) |
| Required env | `VITE_API_BASE_URL=https://skylab-lime.vercel.app/api` | Same variables as the single project |

In the split layout the SPA is a static site that calls the API with an absolute URL. The API's CORS layer accepts any `skylab-*`, `client-*` or `server-*` `.vercel.app` hostname (including per-deployment previews), the origins listed in `CLIENT_ORIGIN`, and localhost, so preview and alias URLs work without editing environment variables.

Current deployments:

| Layout | URL |
| --- | --- |
| Single project (recommended) | <https://skylab-lime.vercel.app> |
| Split frontend | <https://client-sand-omega-13.vercel.app> |
| Split API | <https://server-bay-pi-44.vercel.app/api/health> |

If a deployment URL shows the Vercel login page instead of the app, disable **Vercel Authentication** for that project (Project → Settings → Deployment Protection). It is not needed for this application; Supabase Auth already protects patient data.

## First deploy

```bash
npx vercel link --project skylab
npx vercel env add DATABASE_URL production --sensitive
# ...repeat for each variable above
npx vercel deploy --prod
```

The GitHub repository is connected to the Vercel project, so later pushes to `main` deploy automatically.

## Demo accounts

The production database is seeded with synthetic data:

- 17 catalogue tests and rolling collection slots
- 12 bookings across every workflow status
- 8 published reports with generated PDFs stored in Supabase Storage
- Demo patients: `shayan@example.com`, `ahmed@example.com`, `ayesha@example.com`
- Demo administrator: `admin@skylab.local`

Demo patient and demo administrator passwords are `demo123456`. These are **synthetic demonstration accounts**; do not reuse them for real deployments.

The owner administrator account is separate and its credentials are not stored in this repository. Set `ADMIN_EMAILS` to that address and sign in once; the profile is promoted automatically.

## Seeding a Supabase project

```bash
npm run db:migrate                              # schema, RLS policies, trigger, buckets
npm run db:seed -w server -- --no-demo          # catalogue + slots only
npm run db:seed -w server -- --demo             # demo auth accounts + bookings, reports, PDFs
```

`--demo` first creates the synthetic Supabase Auth accounts with fixed UUIDs (`admin@skylab.local` and the three demo patients, password `demo123456`), then writes the demo profiles and bookings that reference them. The accounts satisfy the `profiles.id → auth.users(id)` foreign key and can actually sign in. Run `npm run db:demo-users` on its own to repair or recreate those auth rows later.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `ERR_REQUIRE_ESM` in function logs | Keep `api/index.mjs` and the tsup ESM build; do not convert the server to CommonJS. |
| `DATABASE_URL (Supabase Postgres) is required in production` | Add the environment variable and redeploy (env changes need a new deployment). |
| 500 on `/api/health` | Check function logs with `npx vercel logs https://<deployment-url>`. |
| CORS errors | `CLIENT_ORIGIN` must match the deployed origin exactly. |
| Sign-in fails with invalid credentials | Confirm the user exists in Supabase Auth and `ADMIN_EMAILS` matches the profile email. |
| Google button errors | Enable the Google provider in Supabase Auth and add `<origin>/auth/callback` to the redirect allow-list. |
## Performance notes

- Supabase access tokens are verified locally in the API against the project's cached JWKS (${SUPABASE_URL}/auth/v1/.well-known/jwks.json), so authenticated requests avoid an Auth round-trip. Legacy tokens still fall back to Supabase Auth \getUser\.
- The admin dashboard analytics bundle is fetched in a single SQL statement. Use the transaction pooler (port 6543) with \PG_POOL_MAX=2\ on serverless.
- \GET /api/config\ is cached briefly in the browser and served with \Cache-Control: public, max-age=30, stale-while-revalidate=300\; the login form renders before configuration finishes loading.
- The marketing page's 3D hero is a separate lazy-loaded chunk, keeping the initial landing page bundle small.

## Theme switching

Every page supports a black (dark) and white (light) theme. The toggle is in the public header, the login page, and the patient and administrator top bars. The preference is stored in \localStorage\ under \skylab.theme\; when no preference is saved the operating system color scheme is followed. An inline script in \client/index.html\ applies the theme before React renders to prevent a flash of the wrong theme.
