import { z } from 'zod';
import { dateStringSchema, optionalPhoneSchema, strictText } from './common';

export const devLoginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
    fullName: z.string().trim().max(120).optional(),
  })
  .strict();

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
    password: z
      .string()
      .min(6, 'Use a password with at least 6 characters.')
      .max(72, 'Passwords can be at most 72 characters.'),
    fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    fullName: strictText(2, 120, 'Full name').optional(),
    phone: optionalPhoneSchema,
    dateOfBirth: z.union([dateStringSchema, z.literal(''), z.null()]).optional(),
    addressLine: z.string().trim().max(300).optional().or(z.literal('')),
    city: z.string().trim().max(80).optional().or(z.literal('')),
    emergencyContact: optionalPhoneSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Enter your current password.')
      .max(72, 'Passwords can be at most 72 characters.'),
    newPassword: z
      .string()
      .min(8, 'Use a new password with at least 8 characters.')
      .max(72, 'Passwords can be at most 72 characters.'),
  })
  .strict()
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: 'Choose a new password that is different from your current password.',
    path: ['newPassword'],
  });
