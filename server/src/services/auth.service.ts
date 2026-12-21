import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import { badRequest, conflict, serviceUnavailable, unauthorized } from '../lib/errors';
export interface Identity {
  id: string;
  email: string | null;
  fullName: string | null;
  avatarUrl: string | null;
}

let supabaseAuthClient: SupabaseClient | null = null;

function getSupabaseAuthClient(): SupabaseClient {
  if (!supabaseAuthClient) {
    supabaseAuthClient = createClient(env.supabaseUrl!, env.supabaseAnonKey!, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  }
  return supabaseAuthClient;
}

const DEV_ISSUER = 'skylab-dev';
const DEV_AUDIENCE = 'skylab';

export async function signDevToken(identity: Identity): Promise<string> {
  if (!env.devAuthEnabled) throw unauthorized('Development sign-in is disabled.');
  return new SignJWT({ email: identity.email, name: identity.fullName, avatar: identity.avatarUrl })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(identity.id)
    .setIssuer(DEV_ISSUER)
    .setAudience(DEV_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(new TextEncoder().encode(env.devAuthSecret));
}

async function verifyDevToken(token: string): Promise<Identity | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.devAuthSecret), {
      issuer: DEV_ISSUER,
      audience: DEV_AUDIENCE,
    });
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      email: (payload.email as string) || null,
      fullName: (payload.name as string) || null,
      avatarUrl: (payload.avatar as string) || null,
    };
  } catch {
    return null;
  }
}

let supabaseJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getSupabaseJwks() {
  if (!supabaseJwks && env.supabaseUrl) {
    const base = env.supabaseUrl.replace(/\/$/, '');
    const url = env.supabaseJwksUrl || `${base}/auth/v1/.well-known/jwks.json`;
    supabaseJwks = createRemoteJWKSet(new URL(url), {
      cooldownDuration: 300_000,
      cacheMaxAge: 600_000,
    });
  }
  return supabaseJwks;
}

async function verifySupabaseToken(token: string): Promise<Identity | null> {
  if (!env.supabaseUrl) return null;
  const jwks = getSupabaseJwks();
  if (!jwks) return null;
  try {
    const base = env.supabaseUrl.replace(/\/$/, '');
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `${base}/auth/v1`,
      audience: 'authenticated',
    });
    if (!payload.sub) return null;
    const metadata = (payload.user_metadata ?? {}) as Record<string, unknown>;
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      fullName:
        (typeof metadata.full_name === 'string' && metadata.full_name) ||
        (typeof metadata.name === 'string' && metadata.name) ||
        null,
      avatarUrl:
        (typeof metadata.avatar_url === 'string' && metadata.avatar_url) ||
        (typeof metadata.picture === 'string' && metadata.picture) ||
        null,
    };
  } catch {
    return null;
  }
}

/**
 * Trusted identity resolution. The browser never supplies its own user id or
 * role: the token is verified here and the profile (and role) is read from the
 * database afterwards. Supabase access tokens are verified locally against the
 * project JWKS (cached per instance) to avoid an Auth round-trip on every API
 * request; legacy tokens fall back to the Auth server.
 */
export async function resolveIdentity(token: string): Promise<Identity> {
  if (env.authMode === 'supabase') {
    const verified = await verifySupabaseToken(token);
    if (verified) return verified;

    const { data, error } = await getSupabaseAuthClient().auth.getUser(token);
    if (error || !data.user) {
      throw unauthorized('Your sign-in session is invalid or has expired. Please sign in again.');
    }
    const metadata = data.user.user_metadata ?? {};
    return {
      id: data.user.id,
      email: data.user.email ?? null,
      fullName: (metadata.full_name as string) || (metadata.name as string) || null,
      avatarUrl: (metadata.avatar_url as string) || null,
    };
  }

  const identity = await verifyDevToken(token);
  if (!identity) {
    throw unauthorized('Your development session is invalid or has expired. Please sign in again.');
  }
  return identity;
}

export function devIdentityForEmail(email: string, fullName?: string | null): Identity {
  const normalized = email.trim().toLowerCase();
  // Deterministic UUID v4-shaped ids keep demo sessions stable across restarts.
  const bytes = new TextEncoder().encode(normalized);
  let hash = 0;
  for (const byte of bytes) hash = (hash * 31 + byte) >>> 0;
  const hex = hash.toString(16).padStart(8, '0');
  const id = `f${hex.slice(0, 7)}-0000-4000-8000-${hash.toString(16).padStart(12, '0').slice(-12)}`;
  return {
    id,
    email: normalized,
    fullName: fullName?.trim() || normalized.split('@')[0]!.replace(/[._-]+/g, ' '),
    avatarUrl: null,
  };
}

let supabaseAdminClient: SupabaseClient | null = null;

function getSupabaseAdminClient(): SupabaseClient {
  if (!env.supabaseUrl || !env.supabaseServiceKey) {
    throw unauthorized('Account registration is not configured on this server.');
  }
  if (!supabaseAdminClient) {
    supabaseAdminClient = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  }
  return supabaseAdminClient;
}

/**
 * Creates a patient account through the Supabase admin API.
 *
 * The email is marked confirmed so a new patient can sign in immediately; this
 * deployment does not send transactional email. The role is never taken from
 * the request, only from ADMIN_EMAILS inside ensureProfile().
 */
export async function registerPatient(input: {
  email: string;
  password: string;
  fullName: string;
}): Promise<string> {
  const { data, error } = await getSupabaseAdminClient().auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName },
  });

  if (error) {
    if (/already|exists|duplicate/i.test(error.message)) {
      throw conflict('An account with this email address already exists. Sign in instead.');
    }
    throw unauthorized(error.message || 'Registration failed. Please try again.');
  }
  if (!data.user) throw unauthorized('Registration failed. Please try again.');

  return data.user.id;
}

/**
 * Changes a Supabase-managed account password. The current password is
 * verified with the anon key (never trusted from the client), then the
 * service-role client sets the new password. Dev-mode accounts have no
 * password store and receive a clear, user-facing explanation.
 */
export async function changePassword(
  user: { id: string; email: string | null },
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (
    env.authMode !== 'supabase' ||
    !env.supabaseUrl ||
    !env.supabaseAnonKey ||
    !env.supabaseServiceKey
  ) {
    throw badRequest(
      'Password changes are available only for accounts managed by SkyLab cloud sign-in. This local development deployment uses a temporary signed session.',
    );
  }
  if (!user.email) {
    throw badRequest('Your account does not have an email address on file.');
  }
  const { error: verifyError } = await getSupabaseAuthClient().auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (verifyError) {
    if (/invalid login credentials|invalid_grant/i.test(verifyError.message)) {
      throw badRequest('Your current password is incorrect.');
    }
    throw badRequest('Your current password could not be verified. Please try again.');
  }
  const { error: updateError } = await getSupabaseAdminClient().auth.admin.updateUserById(
    user.id,
    { password: newPassword },
  );
  if (updateError) {
    throw serviceUnavailable('Your password could not be updated right now. Please try again.');
  }
}

interface AuthProviders {
  google: boolean;
}

let providersCache: { value: AuthProviders; at: number } | null = null;

/** Which external Supabase Auth providers are currently enabled. */
export async function enabledAuthProviders(): Promise<AuthProviders> {
  if (env.authMode !== 'supabase' || !env.supabaseUrl || !env.supabaseAnonKey) {
    return { google: false };
  }
  if (providersCache && Date.now() - providersCache.at < 5 * 60_000) {
    return providersCache.value;
  }
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: env.supabaseAnonKey },
    });
    const settings = (await response.json()) as { external?: { google?: boolean } };
    const value: AuthProviders = { google: Boolean(settings.external?.google) };
    providersCache = { value, at: Date.now() };
    return value;
  } catch {
    return { google: false };
  }
}
