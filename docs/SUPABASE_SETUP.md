# Connect SkyLab to Supabase

This guide connects the app to a hosted Supabase project. The local zero-config
mode (PGlite) is unchanged; Supabase is enabled only when the variables below
are present in the root `.env`.

> Keep `.env` out of Git. The repository's `.gitignore` already excludes it.
> Never put the service-role/secret key in a `VITE_*` variable.

---

## 1. Create the project

1. Sign in at <https://supabase.com/dashboard>.
2. **New project** -> choose an organization, name, database password and a
   region close to you.
3. Save the database password in a password manager. It is shown only when the
   project is created.

## 2. Copy the database connection string

Open the project, click **Connect** (or **Project Settings -> Database ->
Connection string**) and select **URI**.

Use the **Transaction pooler** URI (port `6543`). Serverless functions scale
horizontally and each instance opens database connections; the session pooler
(port `5432`) caps concurrent clients at 15 per project and can reject requests
with `EMAXCONNSESSION`. The transaction pooler is built for serverless traffic
and works for the API and the migration script:

```text
postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:6543/postgres
```

The direct `db.<project-ref>.supabase.co` host is IPv6-only on many projects.
If your network does not support IPv6, the transaction pooler URI is the right
choice.

Replace `[YOUR-PASSWORD]` with the database password. If the password contains
characters such as `@`, `#`, `/` or `:`, percent-encode them (`@` becomes
`%40`, `#` becomes `%23`). Do not add quotes around the value in `.env`.

This value becomes `DATABASE_URL`.

## 3. Copy the API keys

Open **Project Settings -> API** (in newer dashboards: **API Keys**).

Copy:

- **Project URL** -> `SUPABASE_URL`
- **Publishable key** or legacy **anon public** key -> `SUPABASE_ANON_KEY`
- **Secret key** or legacy **service_role** key -> `SUPABASE_SERVICE_ROLE_KEY`

The publishable/anon key may be used by the browser. The secret/service-role key
must stay on the server. If your project shows both the new and legacy keys, the
legacy `anon` and `service_role` JWT keys are the most compatible choice for
this version of `@supabase/supabase-js`.

## 4. Create the root `.env`

In `D:\VS CODE\FYP`:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set at least:

```dotenv
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
APP_URL=http://localhost:5000

DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<publishable-or-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<secret-or-service-role-key>

# Put your Google account here for the first admin. Remove it after promotion
# if you prefer to manage roles manually.
ADMIN_EMAILS=you@example.com

# Optional; defaults are already private.
SUPABASE_STORAGE_BUCKET=medical-reports
PAYMENT_RECEIPT_BUCKET=payment-receipts

VITE_API_BASE_URL=
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

`VITE_SUPABASE_*` can stay empty: the browser reads `/api/config` at runtime.
Use `NODE_ENV=production` only for a real deployment. In production the server
refuses to start without Supabase Auth, Supabase Storage and a real
`DATABASE_URL`.

## 5. Apply the schema and seed the catalogue

From the repository root:

```powershell
npm run db:migrate
npm run db:seed -w server -- --no-demo
```

What happens:

- `db:migrate` creates the tables, payment tables, RLS policies, auth trigger
  and both private storage buckets.
- `db:seed --no-demo` adds the test catalogue, collection slots and settings.
  Synthetic demo bookings/reports are automatically skipped on Supabase because
  they need matching `auth.users` rows. Pass `--demo` instead: the command first
  creates the demo auth accounts (password `demo123456`), then writes the demo
  data that references them (see [DEPLOYMENT.md](DEPLOYMENT.md)).
- If `ADMIN_EMAILS` is set, the seed logs that the administrator will be
  promoted after their first sign-in. It does not create a detached profile.

To use the Supabase CLI instead:

```powershell
npm run db:sql
supabase link --project-ref <project-ref>
supabase db push
```

The generated SQL is `supabase/migrations/20260101000000_init.sql`.

## 6. Enable Google sign-in

1. In Google Cloud Console, create an OAuth **Web application** client.
2. Add this authorized redirect URI:

   ```text
   https://<project-ref>.supabase.co/auth/v1/callback
   ```

3. In Supabase: **Authentication -> Providers -> Google**, enable it and paste
   the Google client ID and secret.
   For this deployment the redirect URI in Google Cloud Console is:

   ```text
   https://gfsvzhnldhfyyebfeabi.supabase.co/auth/v1/callback
   ```

4. In **Authentication -> URL Configuration**:
   - Site URL: `https://skylab-lime.vercel.app`
   - Redirect URLs:
     - `http://localhost:5173/auth/callback`
     - `https://skylab-lime.vercel.app/auth/callback`
     - `https://client-sand-omega-13.vercel.app/auth/callback`

   The API caches the provider list for up to 5 minutes per warm serverless instance (GET /api/config), so allow a few minutes or trigger a new deployment after enabling the provider. The browser also caches /api/config briefly and renders the email/password form immediately on repeat visits.

The login page only shows the Google button after the API reports the provider as enabled (`GET /api/config` → `authProviders.google`), so no frontend redeploy is needed after toggling the provider.

The app's callback route is `/auth/callback`. When the redirect fails with
`redirect_uri_mismatch`, the Google and Supabase URL lists do not exactly match.

## 7. Verify storage

The migration creates two **private** buckets:

- `medical-reports`
- `payment-receipts`

Check **Storage** in the dashboard. If a bucket is missing, create it with
**Public bucket disabled**. Do not add public read policies; the API issues
short-lived signed URLs after checking ownership.

## 8. Verify the data in the dashboard

Open **Table Editor** and confirm the tables exist, including `profiles`,
`lab_tests`, `collection_slots`, `bookings`, `payments`, `reports`,
`audit_logs` and `app_settings`.

Or run this in **SQL Editor**:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

select id, name, public
from storage.buckets
where id in ('medical-reports', 'payment-receipts');

select count(*) as tests from public.lab_tests;
select count(*) as slots from public.collection_slots;
```

All application tables should report `rowsecurity = true` and both buckets
should report `public = false`.

## 9. Start the app and create the first admin

```powershell
npm run dev
```

Open <http://localhost:5173>, choose **Continue with Google**, and sign in with
the address in `ADMIN_EMAILS`. The server creates the profile and promotes it to
admin. Open `/admin` to confirm access.

If the account is not an admin:

- Make sure `ADMIN_EMAILS` exactly matches the Google email (case-insensitive).
- Sign out and sign in again so the server re-evaluates the role.
- Or, after the first sign-in, run:

  ```powershell
  npm run db:admin -- you@example.com
  ```

On Supabase this command only promotes an existing profile; it will not create a
profile without an `auth.users` row. Sign in first, then rerun it.

## 10. Switch back to local mode

Either remove/rename `.env`, or leave `DATABASE_URL`, `SUPABASE_URL` and the
Supabase keys empty. With no Supabase configuration the app returns to PGlite in
`server/.data` and local file storage. Supabase data is not touched.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `password authentication failed` | Re-copy the connection string and percent-encode the database password. |
| `getaddrinfo ENOTFOUND` or a timeout on `db.<ref>.supabase.co` | Use the **Transaction pooler** URI (port `6543`) instead of the direct connection. |
| `EMAXCONNSESSION max clients reached in session mode` | Switch `DATABASE_URL` to the **Transaction pooler** (port `6543`). `PG_POOL_MAX` (default `2` on Vercel) limits connections per function instance. |
| `self-signed certificate` / SSL error | Set `DATABASE_SSL=true`; non-local URLs already enable SSL by default. |
| `relation "auth.users" does not exist` | The connection is not a Supabase database, or you used the wrong database/user. |
| Policies fail during migration | Run the generated SQL in **SQL Editor** as the project owner, then run `npm run db:migrate` again. |
| `db:admin` says no profile exists | Sign in with Google once, then run the command again. |
| `Invalid API key` | Check that the anon/publishable key is in `SUPABASE_ANON_KEY` and the secret/service-role key is in `SUPABASE_SERVICE_ROLE_KEY`. |
| Google returns `redirect_uri_mismatch` | Add the exact Supabase callback URL to Google and the exact app callback URL to Supabase. |
| Report upload fails with bucket not found | Create `medical-reports` as a private bucket, or rerun `npm run db:migrate` with the service-role key configured. |
| Changes do not appear in Supabase | Check the API server is using the new `.env` (restart `npm run dev`). |

## Security rules

- `.env` is ignored by Git; never force-add it.
- The service-role/secret key is server-only.
- Both storage buckets stay private.
- RLS policies are defense in depth; the API still checks every request.
- Rotate the database password and API keys immediately if they are exposed.
