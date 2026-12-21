import { Router } from 'express';
import { asyncHandler, ok } from '../lib/http';
import { authenticate } from '../middleware/auth';
import { authLimiter } from '../middleware/rate-limit';
import { validate } from '../middleware/validate';
import { changePasswordSchema, updateProfileSchema } from '../validators/profile';
import { getDb } from '../db/adapter';
import { getProfileWithDetails, updateProfileName, upsertPatientDetails } from '../repositories/profile.repo';
import { writeAudit } from '../repositories/audit.repo';
import { changePassword } from '../services/auth.service';

export const profileRouter = Router();

profileRouter.use(authenticate);

profileRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const profile = await getProfileWithDetails(getDb(), req.user!.id);
    ok(res, { user: req.user, profile });
  }),
);

profileRouter.patch(
  '/',
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const input = req.body as {
      fullName?: string;
      phone?: string;
      dateOfBirth?: string | null;
      addressLine?: string;
      city?: string;
      emergencyContact?: string;
    };
    const db = getDb();
    if (input.fullName !== undefined) {
      await updateProfileName(db, req.user!.id, input.fullName);
      req.user!.fullName = input.fullName;
    }
    const hasDetails = ['phone', 'dateOfBirth', 'addressLine', 'city', 'emergencyContact'].some(
      (key) => (input as Record<string, unknown>)[key] !== undefined,
    );
    if (hasDetails) {
      await upsertPatientDetails(db, req.user!.id, {
        phone: input.phone,
        date_of_birth: input.dateOfBirth === '' ? null : input.dateOfBirth,
        address_line: input.addressLine,
        city: input.city,
        emergency_contact: input.emergencyContact,
      });
    }
    const profile = await getProfileWithDetails(db, req.user!.id);
    ok(res, { user: req.user, profile });
  }),
);

profileRouter.post(
  '/password',
  authLimiter,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };
    await changePassword(
      { id: req.user!.id, email: req.user!.email ?? null },
      currentPassword,
      newPassword,
    );
    await writeAudit(getDb(), req.user!, 'profile.password_changed', 'profile', req.user!.id, {});
    ok(res, { changed: true });
  }),
);
