import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, CheckCircle2, LogOut, Mail, MapPin, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { cn, formatDate, initials } from '@/lib/utils';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120, 'That name is too long.'),
  phone: z
    .string()
    .trim()
    .max(24, 'That phone number is too long.')
    .refine((value) => !value || /^\+?[\d\s\-()]+$/.test(value), 'Use only digits, spaces, +, - and parentheses.')
    .optional()
    .or(z.literal('')),
  dateOfBirth: z.string().optional(),
  addressLine: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  emergencyContact: z
    .string()
    .trim()
    .max(24)
    .refine((value) => !value || /^\+?[\d\s\-()]+$/.test(value), 'Use only digits, spaces, +, - and parentheses.')
    .optional()
    .or(z.literal('')),
});

type FormValues = z.infer<typeof schema>;

export default function PatientProfilePage() {
  const { profile, user, signOut, refreshProfile, config } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: '',
      phone: '',
      dateOfBirth: '',
      addressLine: '',
      city: '',
      emergencyContact: '',
    },
  });

  useEffect(() => {
    if (!profile) return;
    form.reset({
      fullName: profile.full_name ?? '',
      phone: profile.phone ?? '',
      dateOfBirth: profile.date_of_birth ?? '',
      addressLine: profile.address_line ?? '',
      city: profile.city ?? '',
      emergencyContact: profile.emergency_contact ?? '',
    });
  }, [profile, form]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      api.profile.update({
        fullName: values.fullName.trim(),
        phone: values.phone?.trim() || undefined,
        dateOfBirth: values.dateOfBirth || null,
        addressLine: values.addressLine?.trim() ?? '',
        city: values.city?.trim() ?? '',
        emergencyContact: values.emergencyContact?.trim() || undefined,
      }),
    onSuccess: async () => {
      await refreshProfile();
      toast.success('Profile updated', 'Your collection details have been saved.');
    },
    onError: (error) => toast.error('Could not save profile', error instanceof Error ? error.message : undefined),
  });

  const onSubmit = form.handleSubmit((values) => mutation.mutate(values));
  const hasChanges = form.formState.isDirty;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Account</p>
        <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Profile & security</h1>
        <p className="mt-1.5 text-[13px] text-navy-500">
          Keep your contact and collection details up to date so the laboratory can reach you.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <form onSubmit={onSubmit} className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <UserRound className="h-4 w-4 text-brand-500" /> Personal & collection details
              </h2>
              <p className="mt-0.5 text-[11px] text-navy-400">Visible to authorised laboratory staff for your bookings.</p>
            </div>
            {hasChanges && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-700 ring-1 ring-amber-200">Unsaved</span>}
          </div>

          <div className="space-y-4 px-5 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                required
                {...form.register('fullName')}
                error={form.formState.errors.fullName?.message}
                placeholder="Your full name"
              />
              <Input
                label="Phone number"
                type="tel"
                {...form.register('phone')}
                error={form.formState.errors.phone?.message}
                placeholder="+92 300 1234567"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Date of birth"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                {...form.register('dateOfBirth')}
                error={form.formState.errors.dateOfBirth?.message}
              />
              <Input
                label="Emergency contact"
                type="tel"
                {...form.register('emergencyContact')}
                error={form.formState.errors.emergencyContact?.message}
                placeholder="Optional"
              />
            </div>

            <Input
              label="Collection address"
              {...form.register('addressLine')}
              error={form.formState.errors.addressLine?.message}
              placeholder="House / flat, street, area"
              hint={<><MapPin className="h-3.5 w-3.5" /> Used to prefill new bookings.</>}
            />
            <Input
              label="City"
              {...form.register('city')}
              error={form.formState.errors.city?.message}
              placeholder="Karachi"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 bg-navy-50/40 px-5 py-4">
            <p className="text-[10.5px] text-navy-400">Changes apply to future bookings and do not alter published reports.</p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => form.reset()} disabled={!hasChanges}>
                Reset
              </Button>
              <Button type="submit" size="sm" loading={mutation.isPending} disabled={!hasChanges} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                Save changes
              </Button>
            </div>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="surface p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-indigo-500 text-sm font-bold text-white">
                {initials(user?.fullName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-bold text-navy-900">{user?.fullName}</p>
                <p className="truncate text-[11px] text-navy-400">{user?.email}</p>
              </div>
            </div>
            <div className="mt-4 space-y-2.5 border-t border-navy-100 pt-4 text-[11.5px]">
              <p className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-navy-400"><Mail className="h-3.5 w-3.5" /> Email</span>
                <span className="truncate font-medium text-navy-700">{user?.email}</span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-navy-400"><ShieldCheck className="h-3.5 w-3.5" /> Role</span>
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-brand-700">Patient</span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-navy-400"><CalendarDays className="h-3.5 w-3.5" /> Member since</span>
                <span className="font-medium text-navy-700">{formatDate(profile?.created_at)}</span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-navy-400"><Phone className="h-3.5 w-3.5" /> Phone</span>
                <span className="font-medium text-navy-700">{profile?.phone ?? 'Not set'}</span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-navy-100 bg-white p-4">
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-900">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-500" /> Security
            </p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-navy-400">
              {config?.authMode === 'supabase'
                ? 'Your account is protected by Google sign-in through Supabase Auth. SkyLab never stores your Google password.'
                : 'Local development mode uses a signed session token. In production, sign-in is handled securely by Supabase Auth.'}
            </p>
            <Button
              variant="outline"
              size="sm"
              className={cn('mt-3 w-full', 'text-rose-600 hover:border-rose-200 hover:bg-rose-50')}
              onClick={() => void signOut().then(() => navigate('/'))}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
            >
              Sign out of SkyLab
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
