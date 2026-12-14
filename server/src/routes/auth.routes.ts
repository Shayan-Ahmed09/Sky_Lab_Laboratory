import { Router } from 'express';
import { asyncHandler, ok } from '../lib/http';
import { forbidden, notFound } from '../lib/errors';
import { authenticate } from '../middleware/auth';
import { authLimiter } from '../middleware/rate-limit';
import { validate } from '../middleware/validate';
import { devLoginSchema, registerSchema } from '../validators/profile';
import { env } from '../config/env';
import { getDb } from '../db/adapter';
import { ensureProfile } from '../db/seed';
import { devIdentityForEmail, registerPatient, signDevToken } from '../services/auth.service';
import { getProfileWithDetails } from '../repositories/profile.repo';
import type { Row } from '../db/adapter';

export const authRouter = Router();

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const profile = await getProfileWithDetails(getDb(), req.user!.id);
    ok(res, { user: req.user, profile });
  }),
);

authRouter.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    if (env.authMode !== 'supabase') {
      throw notFound('Account registration requires Supabase Auth on this server.');
    }
    const { email, password, fullName } = req.body as {
      email: string;
      password: string;
      fullName: string;
    };

    const userId = await registerPatient({ email, password, fullName });
    const profile = await ensureProfile(getDb(), { id: userId, email, fullName });
    const details = await getProfileWithDetails(getDb(), profile.id);

    ok(res, {
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        role: profile.role,
        avatarUrl: profile.avatar_url,
      },
      profile: details,
    });
  }),
);

authRouter.post(
  '/dev-login',
  authLimiter,
  validate({ body: devLoginSchema }),
  asyncHandler(async (req, res) => {
    if (!env.devAuthEnabled) {
      throw notFound('Development sign-in is not enabled on this server.');
    }
    const { email, fullName } = req.body as { email: string; fullName?: string };

    // Reuse seeded/demo profiles that already own this email so demonstration
    // accounts keep their booking and report history.
    const existing = await getDb().query<Row>('SELECT * FROM profiles WHERE lower(email) = lower($1)', [email]);
    const identity = devIdentityForEmail(email, fullName);
    if (existing[0]) {
      identity.id = existing[0].id;
      identity.fullName = existing[0].full_name || identity.fullName;
    }

    const profile = await ensureProfile(getDb(), identity);
    if (!profile.is_active) throw forbidden('This account has been deactivated.');

    const token = await signDevToken(identity);
    const details = await getProfileWithDetails(getDb(), profile.id);
    ok(res, {
      token,
      expiresIn: 7 * 24 * 60 * 60,
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        role: profile.role,
        avatarUrl: profile.avatar_url,
      },
      profile: details,
    });
  }),
);
