import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/adapter';
import { ensureProfile } from '../db/seed';
import { findProfileById } from '../repositories/profile.repo';
import { forbidden, unauthorized } from '../lib/errors';
import { resolveIdentity } from '../services/auth.service';
import { env } from '../config/env';

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization ?? '';
    if (!header.toLowerCase().startsWith('bearer ')) {
      throw unauthorized('Sign in to continue.');
    }
    const token = header.slice(7).trim();
    if (!token) throw unauthorized('Sign in to continue.');

    const identity = await resolveIdentity(token);
    let profile = await findProfileById(getDb(), identity.id);
    if (!profile) {
      profile = await ensureProfile(getDb(), identity);
    }

    // The environment-controlled allow-list is authoritative for promotion.
    if (
      profile.role !== 'admin' &&
      profile.email &&
      env.adminEmails.includes(String(profile.email).toLowerCase())
    ) {
      await getDb().query("UPDATE profiles SET role = 'admin' WHERE id = $1", [profile.id]);
      profile.role = 'admin';
    }

    if (!profile.is_active) {
      throw forbidden('This account has been deactivated. Contact SkyLab support.');
    }

    req.user = {
      id: profile.id,
      email: profile.email ?? identity.email,
      fullName: profile.full_name || identity.fullName || 'SkyLab User',
      role: profile.role === 'admin' ? 'admin' : 'patient',
      avatarUrl: profile.avatar_url ?? identity.avatarUrl,
      isActive: true,
    };
    req.accessToken = token;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'admin') {
    return next(forbidden('Administrator access is required for this action.'));
  }
  next();
}
