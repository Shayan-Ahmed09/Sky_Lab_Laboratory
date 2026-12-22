import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Clock3,
  CreditCard,
  Info,
  LifeBuoy,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Wallet,
  Wand2,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { cn } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { AppSettings } from '@/types';

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
];

export default function AdminSettingsPage() {
  const [form, setForm] = useState<AppSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.admin.settings() });

  useEffect(() => {
    if (settingsQuery.data) setForm(settingsQuery.data.settings);
  }, [settingsQuery.data]);

  const original = settingsQuery.data?.settings;
  const gatewayConfigured = settingsQuery.data?.gateway_configured ?? false;
  const dirty = useMemo(() => Boolean(form && original && JSON.stringify(form) !== JSON.stringify(original)), [form, original]);

  const save = useMutation({
    mutationFn: () => {
      if (!form) throw new Error('Settings are not loaded yet.');
      if (form.slotWindows.length === 0) throw new Error('Add at least one collection window.');
      if (!/^0?3\d{9}$/.test(form.easypaisaReceivingNumber.trim())) {
        throw new Error('Enter a valid Easypaisa mobile number (for example 03113496516).');
      }
      if (!form.easypaisaAccountTitle.trim()) throw new Error('Enter the Easypaisa account title.');
      if (Number(form.homeCollectionFee) < 0) throw new Error('The home collection fee cannot be negative.');
      const sorted = [...form.slotWindows].sort((a, b) => a.start.localeCompare(b.start));
      for (let index = 0; index < sorted.length; index += 1) {
        const window = sorted[index]!;
        if (!window.label.trim()) throw new Error('Each collection window needs a label.');
        if (!window.start || !window.end) throw new Error('Each collection window needs a start and end time.');
        if (window.end <= window.start) throw new Error(`“${window.label}” ends before it starts.`);
        if (!Number(window.capacity) || Number(window.capacity) < 1) throw new Error(`“${window.label}” needs a capacity of at least 1.`);
        const previous = sorted[index - 1];
        if (previous && previous.end > window.start) {
          throw new Error(`“${previous.label}” overlaps “${window.label}”.`);
        }
      }
      return api.admin.updateSettings({
        slotWindows: form.slotWindows.map((window) => ({
          key: window.key,
          label: window.label.trim(),
          start: window.start,
          end: window.end,
          capacity: Number(window.capacity),
        })),
        closedWeekdays: form.closedWeekdays,
        bookingHorizonDays: Number(form.bookingHorizonDays),
        allowPatientCancellation: form.allowPatientCancellation,
        supportEmail: form.supportEmail.trim(),
        supportPhone: form.supportPhone.trim(),
        supportHours: form.supportHours.trim(),
        paymentMode: form.paymentMode,
        paymentRequired: form.paymentRequired,
        homeCollectionFee: Number(form.homeCollectionFee),
        easypaisaReceivingNumber: form.easypaisaReceivingNumber.trim(),
        easypaisaAccountTitle: form.easypaisaAccountTitle.trim(),
      });
    },
    onSuccess: ({ settings }) => {
      setForm(settings);
      setError(null);
      toast.success('Settings saved', 'New bookings and the schedule generator now use these values.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
      void queryClient.invalidateQueries({ queryKey: ['config'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Settings could not be saved.'),
  });

  if (settingsQuery.isLoading || !form) {
    if (settingsQuery.isError) {
      return <ErrorState title="Settings could not be loaded" message={(settingsQuery.error as Error)?.message} onRetry={() => void settingsQuery.refetch()} />;
    }
    return <PageLoader label="Loading settings…" />;
  }

  const updateWindow = (index: number, patch: Partial<AppSettings['slotWindows'][number]>) => {
    setForm({
      ...form,
      slotWindows: form.slotWindows.map((window, position) => (position === index ? { ...window, ...patch } : window)),
    });
  };

  const addWindow = () => {
    const last = form.slotWindows[form.slotWindows.length - 1];
    const start = last?.end ?? '08:00';
    const end = start === '08:00' ? '10:00' : start === '10:00' ? '12:00' : '14:00';
    setForm({
      ...form,
      slotWindows: [
        ...form.slotWindows,
        { key: `window_${Date.now().toString(36)}`, label: `Window ${form.slotWindows.length + 1}`, start, end, capacity: 6 },
      ],
    });
  };

  const removeWindow = (index: number) => {
    setForm({ ...form, slotWindows: form.slotWindows.filter((_, position) => position !== index) });
  };

  const toggleDay = (day: number) => {
    setForm({
      ...form,
      closedWeekdays: form.closedWeekdays.includes(day)
        ? form.closedWeekdays.filter((value) => value !== day)
        : [...form.closedWeekdays, day].sort((a, b) => a - b),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Settings</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Laboratory configuration</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Default collection windows, booking rules and support contact details.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/slots" className={navButtonClass('outline')}>
            <CalendarDays className="h-4 w-4" /> Schedule
          </Link>
          <Button variant="outline" onClick={() => original && setForm(original)} disabled={!dirty} leftIcon={<RotateCcw className="h-4 w-4" />}>
            Reset
          </Button>
          <Button variant="secondary" loading={save.isPending} loadingText="Saving settings…" disabled={!dirty} onClick={() => save.mutate()} leftIcon={<Save className="h-4 w-4" />}>
            Save settings
          </Button>
        </div>
      </div>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[11.5px] font-medium text-rose-700">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <div className="surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <Clock3 className="h-4 w-4 text-brand-500" /> Default collection windows
                </h2>
                <p className="mt-0.5 text-[10.5px] text-navy-400">
                  Used by the schedule generator. Existing published slots are not modified.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={addWindow} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                Add window
              </Button>
            </div>

            <div className="space-y-2.5 p-4">
              {form.slotWindows.map((window, index) => (
                <div key={window.key} className="rounded-xl border border-navy-100 bg-panel p-3">
                  <div className="grid gap-2 sm:grid-cols-[1fr_110px_110px_110px_auto]">
                    <Input containerClassName="sm:col-span-1" label="Label" value={window.label} onChange={(event) => updateWindow(index, { label: event.target.value })} />
                    <Input label="Start" type="time" value={window.start} onChange={(event) => updateWindow(index, { start: event.target.value })} />
                    <Input label="End" type="time" value={window.end} onChange={(event) => updateWindow(index, { end: event.target.value })} />
                    <Input label="Capacity" type="number" min={1} max={200} value={window.capacity} onChange={(event) => updateWindow(index, { capacity: Number(event.target.value) })} />
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => removeWindow(index)}
                        disabled={form.slotWindows.length === 1}
                        className="flex h-[42px] w-10 items-center justify-center rounded-lg border border-navy-200 bg-surface text-navy-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        aria-label="Remove window"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {form.slotWindows.length === 0 && (
                <p className="rounded-lg border border-dashed border-navy-200 px-4 py-6 text-center text-[11.5px] text-navy-400">
                  No default windows. Add at least one before saving.
                </p>
              )}
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <CalendarDays className="h-4 w-4 text-brand-500" /> Booking rules
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Closed weekdays are skipped by the generator and hidden from public availability.</p>
            </div>
            <div className="space-y-5 px-5 py-5">
              <div>
                <p className="label">Closed weekdays</p>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((day) => {
                    const closed = form.closedWeekdays.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDay(day.value)}
                        className={cn(
                          'h-9 w-12 rounded-lg border text-[11px] font-semibold transition',
                          closed ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-navy-200 bg-surface text-navy-500 hover:border-brand-200 hover:bg-brand-50/40',
                        )}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10px] text-navy-400">
                  {form.closedWeekdays.length === 0 ? 'The laboratory is open every day.' : `Closed on ${form.closedWeekdays.map((day) => WEEKDAYS.find((item) => item.value === day)?.label).join(', ')}.`}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Booking horizon (days)"
                  type="number"
                  min={1}
                  max={60}
                  value={form.bookingHorizonDays}
                  onChange={(event) => setForm({ ...form, bookingHorizonDays: Number(event.target.value) })}
                  hint="How far ahead patients can see availability."
                />
                <Input
                  label="Support hours"
                  value={form.supportHours}
                  maxLength={120}
                  onChange={(event) => setForm({ ...form, supportHours: event.target.value })}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-navy-200 bg-panel p-3.5">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-brand-600"
                  checked={form.allowPatientCancellation}
                  onChange={(event) => setForm({ ...form, allowPatientCancellation: event.target.checked })}
                />
                <span>
                  <span className="block text-[12px] font-semibold text-navy-800">Allow patients to cancel online</span>
                  <span className="mt-0.5 block text-[10.5px] leading-relaxed text-navy-400">
                    Applies before a collector is assigned. Staff can always cancel from the booking workflow.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                    <Wallet className="h-4 w-4 text-brand-500" /> Easypaisa &amp; payments
                  </h2>
                  <p className="mt-0.5 text-[10.5px] text-navy-400">
                    Used for checkout instructions, server-side totals and the verification workflow.
                  </p>
                </div>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider',
                    gatewayConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700',
                  )}
                >
                  {gatewayConfigured ? 'Gateway configured' : 'Manual mode'}
                </span>
              </div>
            </div>
            <div className="space-y-5 px-5 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Payment mode"
                  value={form.paymentMode}
                  onChange={(event) =>
                    setForm({ ...form, paymentMode: event.target.value as AppSettings['paymentMode'] })
                  }
                  hint={
                    gatewayConfigured
                      ? 'Gateway uses the configured merchant checkout and signed callbacks.'
                      : 'Gateway credentials are not configured; manual transfers remain active.'
                  }
                >
                  <option value="manual">Manual Easypaisa transfer</option>
                  <option value="gateway" disabled={!gatewayConfigured}>
                    Easypaisa merchant gateway
                  </option>
                </Select>
                <Input
                  label="Home collection fee (PKR)"
                  type="number"
                  min={0}
                  max={100000}
                  value={form.homeCollectionFee}
                  onChange={(event) => setForm({ ...form, homeCollectionFee: Number(event.target.value) })}
                  hint="Added to the snapshotted test prices when checkout starts."
                />
                <Input
                  label="Easypaisa receiving number"
                  value={form.easypaisaReceivingNumber}
                  maxLength={16}
                  onChange={(event) => setForm({ ...form, easypaisaReceivingNumber: event.target.value })}
                  hint="Shown to patients with a copy button. Keep it in one place only."
                />
                <Input
                  label="Account title"
                  value={form.easypaisaAccountTitle}
                  maxLength={80}
                  onChange={(event) => setForm({ ...form, easypaisaAccountTitle: event.target.value })}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-navy-200 bg-panel p-3.5">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-brand-600"
                  checked={form.paymentRequired}
                  onChange={(event) => setForm({ ...form, paymentRequired: event.target.checked })}
                />
                <span>
                  <span className="block text-[12px] font-semibold text-navy-800">
                    Require a verified payment before booking approval
                  </span>
                  <span className="mt-0.5 block text-[10.5px] leading-relaxed text-navy-400">
                    When enabled, staff cannot approve a booking until its Easypaisa payment is marked paid.
                    Existing bookings and reports are not affected.
                  </span>
                </span>
              </label>

              <div className="flex items-start gap-2 rounded-xl border border-navy-100 bg-navy-50/50 px-3.5 py-2.5 text-[10.5px] leading-relaxed text-navy-500">
                <CreditCard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
                Manual submissions are evidence only. They enter pending verification and can never mark a payment
                paid automatically.
              </div>
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <LifeBuoy className="h-4 w-4 text-brand-500" /> Support contact
              </h2>
            </div>
            <div className="grid gap-4 px-5 py-5 sm:grid-cols-2">
              <Input label="Support email" type="email" value={form.supportEmail} onChange={(event) => setForm({ ...form, supportEmail: event.target.value })} />
              <Input label="Support phone" value={form.supportPhone} maxLength={40} onChange={(event) => setForm({ ...form, supportPhone: event.target.value })} />
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-navy-100 bg-surface p-5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <Settings2 className="h-3.5 w-3.5" /> At a glance
            </p>
            <div className="mt-3 space-y-2.5 text-[11.5px]">
              <Row label="Default windows" value={String(form.slotWindows.length)} />
              <Row label="Daily capacity" value={`${form.slotWindows.reduce((sum, window) => sum + Number(window.capacity || 0), 0)} places`} />
              <Row label="Open days / week" value={`${7 - form.closedWeekdays.length}`} />
              <Row label="Booking horizon" value={`${form.bookingHorizonDays} days`} />
              <Row label="Patient cancellation" value={form.allowPatientCancellation ? 'Allowed' : 'Disabled'} />
              <Row label="Payment mode" value={form.paymentMode === 'gateway' ? 'Gateway' : 'Manual'} />
              <Row label="Collection fee" value={form.homeCollectionFee > 0 ? `Rs ${form.homeCollectionFee}` : 'None'} />
            </div>
            {dirty && (
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[10.5px] font-medium text-amber-800 ring-1 ring-amber-200">
                You have unsaved changes.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-900">
              <Wand2 className="h-3.5 w-3.5" /> Next step
            </p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-brand-900/70">
              After changing the default windows, open the schedule page and generate availability for the coming weeks.
            </p>
            <Link to="/admin/slots" className={navButtonClass('outline', 'mt-3 h-8 w-full rounded-lg text-[11px]')}>
              Open schedule generator
            </Link>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-surface/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
            Settings changes are validated server-side and recorded in the audit log.
          </div>

          <div className="rounded-xl border border-navy-100 bg-surface/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
            <Info className="mb-1 h-3.5 w-3.5 text-navy-300" />
            Slot capacity is enforced inside a database transaction, so two patients cannot take the last place.
          </div>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-navy-400">{label}</span>
      <span className="font-semibold text-navy-800">{value}</span>
    </div>
  );
}
