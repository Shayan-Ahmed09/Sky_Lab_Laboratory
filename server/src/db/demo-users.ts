import { getDb } from './adapter';
import { logger } from '../lib/logger';
import { DEMO_IDS } from './seed';

/**
 * Creates the synthetic auth.users rows that the demonstration dataset refers
 * to. Supabase links `profiles.id` to `auth.users(id)`, so the demo bookings
 * cannot exist without these accounts.
 *
 * Demo accounts use fixed UUIDs (see DEMO_IDS) and the password `demo123456`.
 * The rows are written with the same empty-string token defaults and identity
 * payload that Supabase Auth writes itself, otherwise password sign-in fails
 * with "Database error querying schema".
 */
const DEMO_USERS = [
  { id: DEMO_IDS.admin, email: 'admin@skylab.local', name: 'Dr. Hamza Malik' },
  { id: DEMO_IDS.shayan, email: 'shayan@example.com', name: 'Shayan Khan' },
  { id: DEMO_IDS.ahmed, email: 'ahmed@example.com', name: 'Ahmed Raza' },
  { id: DEMO_IDS.ayesha, email: 'ayesha@example.com', name: 'Ayesha Siddiqui' },
];

export async function seedDemoAuthUsers(): Promise<void> {
  const db = getDb();
  for (const user of DEMO_USERS) {
    await db.query(
      `insert into auth.users (
         instance_id, id, aud, role, email, encrypted_password,
         email_confirmed_at, created_at, updated_at,
         confirmation_token, recovery_token, email_change, email_change_token_new,
         email_change_token_current, phone_change, phone_change_token,
         reauthentication_token,
         raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous
       ) values (
         '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2,
         extensions.crypt('demo123456', extensions.gen_salt('bf')),
         now(), now(), now(),
         '', '', '', '', '', '', '', '',
         '{"provider":"email","providers":["email"]}'::jsonb,
         jsonb_build_object('full_name', $3::text),
         false, false
       )
       on conflict (id) do nothing`,
      [user.id, user.email, user.name],
    );

    await db.query(
      `insert into auth.identities (
         id, user_id, provider_id, provider, identity_data,
         last_sign_in_at, created_at, updated_at
       )
       select gen_random_uuid(), ($1::text)::uuid, $1::text, 'email',
              jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true),
              now(), now(), now()
       where not exists (
         select 1 from auth.identities where user_id = ($1::text)::uuid and provider = 'email'
       )`,
      [user.id, user.email],
    );

    logger.info('seed', 'Demo auth user ready', { email: user.email });
  }
}
