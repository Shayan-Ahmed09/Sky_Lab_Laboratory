import { SignJWT, jwtVerify } from 'jose';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import { unauthorized } from '../lib/errors';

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

/**
 * Trusted identity resolution. The browser never supplies its own user id or
 * role: the token is verified here and the profile (and role) is read from the
 * database afterwards.
 */
export async function resolveIdentity(token: string): Promise<Identity> {
  if (env.authMode === 'supabase') {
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
