import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FlaskConical,
  Home,
  Info,
  MapPin,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  Utensils,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { Logo } from '@/components/brand/Logo';
import { cn, formatCurrency, formatLongDate, formatWindow, ageFromDob } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { AvailabilityDay, LabTest, Slot } from '@/types';

const STEPS = [
  { title: 'Tests', icon: FlaskConical },
  { title: 'Collection', icon: CalendarDays },
  { title: 'Details', icon: UserRound },
  { title: 'Review', icon: ClipboardList },
];

type FormState = {
  patientName: string;
  contactPhone: string;
  addressLine: string;
  city: string;
  dateOfBirth: string;
  emergencyContact: string;
  notes: string;
};

const emptyForm: FormState = {
  patientName: '',
  contactPhone: '',
  addressLine: '',
  city: '',
  dateOfBirth: '',
  emergencyContact: '',
  notes: '',
};

export default function BookingWizardPage() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preselected = params.get('test');
  const toast = useToast();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>(preselected ? [preselected] : []);
  const [slotId, setSlotId] = useState('');
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);
  const [notePreset, setNotePreset] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const testsQuery = useQuery({ queryKey: ['public', 'tests', 'all'], queryFn: () => api.tests.list() });
  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: () => api.tests.categories() });
  const availabilityQuery = useQuery({ queryKey: ['availability', 21], queryFn: () => api.tests.availability(21) });
  const paymentConfigQuery = useQuery({ queryKey: ['payments', 'config'], queryFn: () => api.payments.config() });

  const allTests = testsQuery.data?.tests ?? [];
  const selectedTests = useMemo(
    () => allTests.filter((test) => selectedIds.includes(test.id)),
    [allTests, selectedIds],
  );
  const days = availabilityQuery.data?.days ?? [];
  const activeDay = days.find((day) => day.date === activeDate) ?? days[0];
  const activeSlot = days.flatMap((day) => day.slots).find((slot) => slot.id === slotId);

  useEffect(() => {
    if (!profile) return;
    setForm((current) => ({
      ...current,
      patientName: current.patientName || profile.full_name || '',
      contactPhone: current.contactPhone || profile.phone || '',
      addressLine: current.addressLine || profile.address_line || '',
      city: current.city || profile.city || '',
      dateOfBirth: current.dateOfBirth || profile.date_of_birth || '',
      emergencyContact: current.emergencyContact || profile.emergency_contact || '',
    }));
  }, [profile]);

  useEffect(() => {
    if (!activeDate && days.length) setActiveDate(days[0]!.date);
  }, [days, activeDate]);

  useEffect(() => {
    if (!preselected || !testsQuery.data) return;
    if (!testsQuery.data.tests.some((test) => test.id === preselected)) {
      toast.error('That test is no longer available', 'Browse the current catalogue and choose an available test.');
    }
  }, [preselected, testsQuery.data, toast]);

  const filteredTests = allTests.filter((test) => {
    if (category && test.category_id !== category) return false;
    if (!search.trim()) return true;
    const needle = search.trim().toLowerCase();
    return (
      test.name.toLowerCase().includes(needle) ||
      test.test_code.toLowerCase().includes(needle) ||
      test.description.toLowerCase().includes(needle)
    );
  });

  const subtotal = selectedTests.reduce((sum, test) => sum + (test.price ?? 0), 0);
  const collectionFee = paymentConfigQuery.data?.homeCollectionFee ?? 0;
  const total = subtotal + collectionFee;
  const hasFastingTest = selectedTests.some((test) => test.fasting_required);
  const maxFastingHours = Math.max(0, ...selectedTests.map((test) => test.fasting_hours ?? 0));

  const toggleTest = (test: LabTest) => {
    setSelectedIds((current) => {
      if (current.includes(test.id)) return current.filter((id) => id !== test.id);
      if (current.length >= 12) {
        toast.error('Booking limit reached', 'A single booking can include up to 12 tests.');
        return current;
      }
      return [...current, test.id];
    });
  };

  const validateStep = (index: number): boolean => {
    const next: Record<string, string> = {};
    if (index === 0) {
      if (selectedIds.length === 0) next.tests = 'Select at least one test to continue.';
    }
    if (index === 1) {
      if (!slotId) next.slot = 'Choose a collection window.';
    }
    if (index === 2) {
      if (form.patientName.trim().length < 3) next.patientName = 'Enter the patient’s full name (at least 3 characters).';
      const digits = form.contactPhone.replace(/\D/g, '');
      if (digits.length < 7 || !/^\+?[\d\s\-()]+$/.test(form.contactPhone.trim())) {
        next.contactPhone = 'Enter a valid contact number.';
      }
      if (form.addressLine.trim().length < 10) next.addressLine = 'Enter a complete collection address (at least 10 characters).';
      if (form.city.trim().length < 2) next.city = 'Enter your city.';
      if (!form.dateOfBirth) next.dateOfBirth = 'Enter the patient’s date of birth.';
      else {
        const age = ageFromDob(form.dateOfBirth);
        if (age === null || age > 120 || form.dateOfBirth >= new Date().toISOString().slice(0, 10)) {
          next.dateOfBirth = 'Enter a valid past date of birth.';
        }
      }
      if (form.emergencyContact && form.emergencyContact.replace(/\D/g, '').length < 7) {
        next.emergencyContact = 'Enter a valid emergency contact number, or leave it empty.';
      }
      if (!acknowledged) next.acknowledged = 'Confirm that you have read the preparation instructions.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setErrors({});
    setStep((current) => Math.max(current - 1, 0));
  };

  const createBooking = useMutation({
    mutationFn: () =>
      api.bookings.create({
        testIds: selectedIds,
        slotId,
        patientName: form.patientName.trim(),
        contactPhone: form.contactPhone.trim(),
        addressLine: form.addressLine.trim(),
        city: form.city.trim(),
        dateOfBirth: form.dateOfBirth,
        emergencyContact: form.emergencyContact.trim() || undefined,
        notes: (notePreset === 'other' ? form.notes : notePreset).trim() || undefined,
        preparationAcknowledged: true,
      }),
    onSuccess: ({ booking }) => {
      void queryClient.invalidateQueries({ queryKey: ['patient'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
      toast.success('Booking request submitted', `Reference ${booking.reference}. The laboratory will review your request.`);
      navigate(`/dashboard/bookings/${booking.id}`, { replace: true, state: { justBooked: true } });
    },
    onError: (error) => {
      setSubmitError(error instanceof Error ? error.message : 'The booking could not be submitted.');
      setStep(3);
    },
  });

  const submit = () => {
    setSubmitError(null);
    if (!validateStep(2)) {
      setStep(2);
      return;
    }
    if (!slotId) {
      setStep(1);
      return;
    }
    createBooking.mutate();
  };

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-navy-100 bg-surface/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/dashboard" aria-label="SkyLab"><Logo /></Link>
          <div className="hidden items-center gap-1 text-[11px] font-medium text-navy-400 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-500" />
            Secure booking · Asia/Karachi
          </div>
          <Link to="/dashboard" className="text-[12px] font-semibold text-navy-500 transition hover:text-navy-900">
            Save &amp; exit
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">New home collection</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-[1.8rem]">
            Book your diagnostic tests
          </h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Hello {user?.fullName?.split(' ')[0] ?? 'there'} — complete the steps below. You can review everything before
            submitting.
          </p>
        </div>

        {/* Stepper */}
        <div className="mb-6 grid grid-cols-4 gap-1.5 sm:gap-3">
          {STEPS.map((item, index) => {
            const state = index < step ? 'done' : index === step ? 'current' : 'todo';
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  if (index < step) setStep(index);
                }}
                disabled={index > step}
                className={cn(
                  'group flex items-center gap-2 rounded-xl border px-2.5 py-2.5 text-left transition sm:px-3.5',
                  state === 'current' && 'border-brand-300 bg-brand-50/70 shadow-[0_0_0_3px_rgba(32,177,173,0.08)]',
                  state === 'done' && 'border-navy-200 bg-surface hover:border-brand-200',
                  state === 'todo' && 'border-navy-100 bg-surface/60',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold',
                    state === 'current' && 'bg-brand-500 text-white',
                    state === 'done' && 'bg-emerald-50 text-emerald-600',
                    state === 'todo' && 'bg-navy-100 text-navy-400',
                  )}
                >
                  {state === 'done' ? <Check className="h-3.5 w-3.5" /> : <item.icon className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-navy-300">Step {index + 1}</span>
                  <span className={cn('block truncate text-[12px] font-semibold', state === 'todo' ? 'text-navy-400' : 'text-navy-900')}>
                    {item.title}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22 }}
                className="surface overflow-hidden"
              >
                {step === 0 && (
                  <div>
                    <StepHeader
                      number="01"
                      title="Select your tests"
                      description="Choose one or more tests. Preparation requirements are shown for each test."
                    />
                    <div className="border-b border-navy-100 px-5 py-4 sm:px-6">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
                        <input
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Search tests by name or code…"
                          className="input h-10 pl-10"
                          aria-label="Search tests"
                        />
                      </div>
                      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        <FilterChip active={!category} onClick={() => setCategory('')}>All</FilterChip>
                        {(categoriesQuery.data?.categories ?? []).map((item) => (
                          <FilterChip key={item.id} active={category === item.id} onClick={() => setCategory(item.id)}>
                            {item.name}
                          </FilterChip>
                        ))}
                      </div>
                    </div>

                    <div className="max-h-[520px] overflow-y-auto">
                      {testsQuery.isLoading ? (
                        <div className="space-y-2 p-4">
                          {Array.from({ length: 5 }).map((_, index) => (
                            <Skeleton key={index} className="h-16 w-full rounded-xl" />
                          ))}
                        </div>
                      ) : filteredTests.length === 0 ? (
                        <EmptyState
                          icon={<FlaskConical className="h-6 w-6" />}
                          title="No matching tests"
                          description="Try another search term or category."
                        />
                      ) : (
                        <div className="divide-y divide-navy-100">
                          {filteredTests.map((test) => {
                            const selected = selectedIds.includes(test.id);
                            return (
                              <button
                                key={test.id}
                                type="button"
                                onClick={() => toggleTest(test)}
                                className={cn(
                                  'flex w-full items-start gap-3 px-5 py-3.5 text-left transition sm:px-6',
                                  selected ? 'bg-brand-50/60' : 'hover:bg-navy-50/60',
                                )}
                              >
                                <span
                                  className={cn(
                                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                                    selected ? 'border-brand-500 bg-brand-500 text-white' : 'border-navy-300 bg-surface text-transparent',
                                  )}
                                >
                                  <Check className="h-3 w-3" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="text-[13.5px] font-semibold text-navy-900">{test.name}</span>
                                    <span className="rounded bg-navy-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-navy-500">
                                      {test.test_code}
                                    </span>
                                  </span>
                                  <span className="mt-0.5 line-clamp-1 block text-[11.5px] text-navy-400">{test.description}</span>
                                  <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-navy-500">
                                    <span>{test.category_name}</span>
                                    <span className="text-navy-200">·</span>
                                    <span>{test.sample_type}</span>
                                    <span className="text-navy-200">·</span>
                                    <span>{test.turnaround_hours < 24 ? `${test.turnaround_hours}h` : `${Math.round(test.turnaround_hours / 24)}d`} turnaround</span>
                                    {test.fasting_required && (
                                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-amber-700 ring-1 ring-amber-200">
                                        Fasting{test.fasting_hours ? ` ${test.fasting_hours}h` : ''}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="shrink-0 text-[12.5px] font-bold text-navy-900">{formatCurrency(test.price)}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {errors.tests && <p className="error-text px-5 pb-4 sm:px-6">{errors.tests}</p>}
                  </div>
                )}

                {step === 1 && (
                  <div>
                    <StepHeader
                      number="02"
                      title="Choose a collection window"
                      description="Availability is live and enforced by the laboratory. Times are shown in Asia/Karachi."
                    />
                    <div className="px-5 pb-2 pt-4 sm:px-6">
                      <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                        {availabilityQuery.isLoading
                          ? Array.from({ length: 7 }).map((_, index) => (
                              <Skeleton key={index} className="h-[68px] w-[76px] shrink-0 rounded-xl" />
                            ))
                          : days.map((day) => (
                              <DateChip
                                key={day.date}
                                day={day}
                                active={activeDay?.date === day.date}
                                onClick={() => {
                                  setActiveDate(day.date);
                                  setSlotId('');
                                }}
                              />
                            ))}
                      </div>
                      {!availabilityQuery.isLoading && days.length === 0 && (
                        <EmptyState
                          icon={<CalendarDays className="h-6 w-6" />}
                          title="No collection windows are open"
                          description="The laboratory has not published availability yet. Please contact support or try again later."
                        />
                      )}
                    </div>

                    {activeDay && activeDay.slots.length > 0 && (
                      <div className="px-5 pb-6 pt-2 sm:px-6">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-[12px] font-semibold text-navy-900">{formatLongDate(activeDay.date)}</p>
                          <p className="text-[10.5px] font-medium text-navy-400">{activeDay.slots.length} window(s)</p>
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {activeDay.slots.map((slot) => (
                            <button
                              key={slot.id}
                              type="button"
                              disabled={slot.available <= 0}
                              onClick={() => setSlotId(slot.id)}
                              className={cn(
                                'rounded-xl border p-3.5 text-left transition',
                                slotId === slot.id
                                  ? 'border-brand-400 bg-brand-50/70 shadow-[0_0_0_3px_rgba(32,177,173,0.1)]'
                                  : 'border-navy-200 bg-surface hover:border-brand-200 hover:bg-brand-50/30',
                                slot.available <= 0 && 'cursor-not-allowed opacity-50',
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[12.5px] font-semibold text-navy-900">{slot.label}</p>
                                <span className={cn('h-4 w-4 rounded-full border-2', slotId === slot.id ? 'border-brand-500 bg-brand-500 ring-2 ring-surface' : 'border-navy-300')} />
                              </div>
                              <p className="mt-0.5 text-[11px] text-navy-500">{formatWindow(slot.start_time, slot.end_time)}</p>
                              <p className={cn('mt-2 text-[10px] font-semibold', slot.available <= 3 ? 'text-amber-600' : 'text-emerald-600')}>
                                {slot.available <= 0 ? 'Fully booked' : `${slot.available} of ${slot.capacity} place${slot.capacity === 1 ? '' : 's'} left`}
                              </p>
                            </button>
                          ))}
                        </div>
                        {errors.slot && <p className="error-text mt-3">{errors.slot}</p>}
                      </div>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <StepHeader
                      number="03"
                      title="Collection details & preparation"
                      description="Tell us where to collect the sample. Details are prefilled from your profile where available."
                    />
                    <div className="space-y-4 px-5 py-5 sm:px-6">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input
                          label="Patient full name"
                          required
                          value={form.patientName}
                          onChange={(event) => setForm({ ...form, patientName: event.target.value })}
                          error={errors.patientName}
                          placeholder="As it appears on your ID"
                        />
                        <Input
                          label="Contact number"
                          required
                          type="tel"
                          value={form.contactPhone}
                          onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
                          error={errors.contactPhone}
                          placeholder="+92 300 1234567"
                        />
                      </div>

                      <Input
                        label="Collection address"
                        required
                        value={form.addressLine}
                        onChange={(event) => setForm({ ...form, addressLine: event.target.value })}
                        error={errors.addressLine}
                        placeholder="House / flat, street, area"
                        hint={<><MapPin className="h-3.5 w-3.5" /> The collector will visit this address during your selected window.</>}
                      />

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input
                          label="City"
                          required
                          value={form.city}
                          onChange={(event) => setForm({ ...form, city: event.target.value })}
                          error={errors.city}
                          placeholder="Karachi"
                        />
                        <Input
                          label="Date of birth"
                          required
                          type="date"
                          max={new Date().toISOString().slice(0, 10)}
                          value={form.dateOfBirth}
                          onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
                          error={errors.dateOfBirth}
                        />
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input
                          label="Emergency contact (optional)"
                          type="tel"
                          value={form.emergencyContact}
                          onChange={(event) => setForm({ ...form, emergencyContact: event.target.value })}
                          error={errors.emergencyContact}
                          placeholder="+92 321 7654321"
                        />
                        <Select
                          label="Preferred collection notes"
                          value={notePreset}
                          onChange={(event) => setNotePreset(event.target.value)}
                        >
                          <option value="">No special instructions</option>
                          <option value="Please call on arrival.">Please call on arrival</option>
                          <option value="Gate code required — call for access.">Gate code required</option>
                          <option value="Collect from reception.">Collect from reception</option>
                          <option value="other">Other — add a note</option>
                        </Select>
                      </div>

                      {notePreset === 'other' && (
                        <Textarea
                          label="Additional notes"
                          maxLength={500}
                          value={form.notes}
                          onChange={(event) => setForm({ ...form, notes: event.target.value })}
                          hint="Optional. Do not include sensitive clinical information."
                        />
                      )}

                      <label
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition',
                          acknowledged ? 'border-brand-300 bg-brand-50/60' : 'border-navy-200 bg-panel',
                        )}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 rounded border-navy-300 text-brand-600 accent-brand-600"
                          checked={acknowledged}
                          onChange={(event) => setAcknowledged(event.target.checked)}
                        />
                        <span>
                          <span className="block text-[12.5px] font-semibold text-navy-900">I have read the preparation instructions</span>
                          <span className="mt-1 block text-[11.5px] leading-relaxed text-navy-500">
                            {hasFastingTest
                              ? `One or more selected tests require fasting${maxFastingHours ? ` for up to ${maxFastingHours} hours` : ''}. I will follow the preparation guidance and disclose relevant medications to the collector.`
                              : 'I understand the preparation guidance for my selected tests and will follow it before collection.'}
                          </span>
                          {hasFastingTest && (
                            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <Utensils className="h-2.5 w-2.5" /> Fasting required
                            </span>
                          )}
                        </span>
                      </label>
                      {errors.acknowledged && <p className="error-text">{errors.acknowledged}</p>}
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div>
                    <StepHeader
                      number="04"
                      title="Review & submit"
                      description="Check the details below. The laboratory will review your request before confirming the visit."
                    />
                    <div className="space-y-4 px-5 py-5 sm:px-6">
                      {submitError && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] font-medium text-rose-700">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          {submitError}
                        </div>
                      )}

                      <ReviewBlock title="Tests" icon={<FlaskConical className="h-4 w-4" />} onEdit={() => setStep(0)}>
                        <div className="space-y-1.5">
                          {selectedTests.map((test) => (
                            <div key={test.id} className="flex items-center justify-between gap-3 text-[12.5px]">
                              <span className="text-navy-700">{test.name}</span>
                              <span className="font-semibold text-navy-900">{formatCurrency(test.price)}</span>
                            </div>
                          ))}
                        </div>
                      </ReviewBlock>

                      <ReviewBlock title="Collection" icon={<Home className="h-4 w-4" />} onEdit={() => setStep(1)}>
                        <p className="text-[12.5px] font-semibold text-navy-900">
                          {activeSlot ? formatLongDate(activeSlot.slot_date) : '—'}
                        </p>
                        <p className="mt-0.5 text-[12px] text-navy-500">
                          {activeSlot ? `${activeSlot.label} · ${formatWindow(activeSlot.start_time, activeSlot.end_time)}` : '—'}
                        </p>
                      </ReviewBlock>

                      <ReviewBlock title="Patient & address" icon={<UserRound className="h-4 w-4" />} onEdit={() => setStep(2)}>
                        <dl className="grid gap-x-6 gap-y-2 text-[12.5px] sm:grid-cols-2">
                          <ReviewRow label="Patient" value={form.patientName} />
                          <ReviewRow label="Contact" value={form.contactPhone} />
                          <ReviewRow label="Date of birth" value={form.dateOfBirth} />
                          <ReviewRow label="Emergency contact" value={form.emergencyContact || '—'} />
                          <ReviewRow label="Address" value={`${form.addressLine}, ${form.city}`} className="sm:col-span-2" />
                        </dl>
                      </ReviewBlock>

                      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                        <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-amber-900">
                          <Info className="h-3.5 w-3.5" /> What happens next
                        </p>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-amber-900/75">
                          Your booking is submitted with status <span className="font-semibold">pending review</span>.
                          The laboratory reviews it and assigns a collector. You then pay{' '}
                          <span className="font-semibold">{formatCurrency(total)}</span> via Easypaisa and submit the
                          transaction ID — a staff member verifies it before the payment is marked paid.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-navy-100 bg-navy-50/40 px-5 py-4 sm:px-6">
                  {step === 0 ? (
                    <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-navy-500 hover:text-navy-900">
                      <ArrowLeft className="h-3.5 w-3.5" /> Cancel
                    </Link>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={goBack} leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}>
                      Back
                    </Button>
                  )}
                  {step < STEPS.length - 1 ? (
                    <Button onClick={goNext} rightIcon={<ArrowRight className="h-4 w-4" />}>
                      Continue
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={submit}
                      loading={createBooking.isPending}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    >
                      Submit booking request
                    </Button>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Summary */}
          <aside className="lg:sticky lg:top-[88px] lg:self-start">
            <div className="surface overflow-hidden">
              <div className="border-b border-navy-100 bg-gradient-to-br from-ink-950 to-ink-800 px-5 py-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Your booking</p>
                <div className="mt-1 flex items-end justify-between">
                  <p className="text-[13px] font-semibold text-white">{selectedIds.length} test{selectedIds.length === 1 ? '' : 's'} selected</p>
                  <p className="font-display text-lg font-extrabold text-brand-300">{formatCurrency(total)}</p>
                </div>
              </div>
              <div className="max-h-[300px] overflow-y-auto p-4">
                {selectedTests.length === 0 ? (
                  <div className="py-6 text-center">
                    <FlaskConical className="mx-auto h-7 w-7 text-navy-200" />
                    <p className="mt-2 text-[11.5px] font-medium text-navy-400">No tests selected yet</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedTests.map((test) => (
                      <div key={test.id} className="flex items-start gap-2 rounded-lg border border-navy-100 bg-panel p-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-semibold text-navy-900">{test.name}</p>
                          <p className="text-[10px] text-navy-400">{test.category_name} · {test.sample_type}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleTest(test)}
                          className="rounded-md p-1 text-navy-300 transition hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Remove ${test.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2.5 border-t border-navy-100 bg-navy-50/40 px-4 py-4">
                {activeSlot && (
                  <div className="flex items-start gap-2 text-[11px] text-navy-600">
                    <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
                    <span>
                      <span className="block font-semibold text-navy-900">{formatLongDate(activeSlot.slot_date)}</span>
                      {formatWindow(activeSlot.start_time, activeSlot.end_time)}
                    </span>
                  </div>
                )}
                <div className="space-y-1.5 border-t border-navy-200/60 pt-2.5 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-navy-500">Tests subtotal</span>
                    <span className="font-semibold text-navy-800">{formatCurrency(subtotal)}</span>
                  </div>
                  {collectionFee > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-navy-500">Home collection</span>
                      <span className="font-semibold text-navy-800">{formatCurrency(collectionFee)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-navy-200/60 pt-1.5">
                    <span className="font-medium text-navy-500">Estimated total</span>
                    <span className="text-[14px] font-extrabold text-navy-900">{formatCurrency(total)}</span>
                  </div>
                </div>
                <p className="flex items-center gap-1 text-[10px] text-navy-400">
                  <CreditCard className="h-3 w-3" /> Pay with Easypaisa after submitting your booking.
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-navy-100 bg-surface/70 p-3.5">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold text-navy-700">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-500" /> Privacy notice
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-navy-400">
                Your details are used only to fulfil this home collection and are visible to authorised laboratory staff.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function StepHeader({ number, title, description }: { number: string; title: string; description: string }) {
  return (
    <div className="border-b border-navy-100 px-5 py-5 sm:px-6">
      <div className="flex items-start gap-3">
        <span className="font-display text-2xl font-extrabold text-navy-100">{number}</span>
        <div>
          <h2 className="text-[16px] font-bold text-navy-950">{title}</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-navy-400">{description}</p>
        </div>
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition',
        active ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-navy-200 bg-surface text-navy-500 hover:border-navy-300',
      )}
    >
      {children}
    </button>
  );
}

function DateChip({ day, active, onClick }: { day: AvailabilityDay; active: boolean; onClick: () => void }) {
  const date = new Date(`${day.date}T00:00:00`);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const dayNumber = date.getDate();
  const month = date.toLocaleDateString('en-GB', { month: 'short' });
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-[72px] shrink-0 flex-col items-center rounded-xl border py-2 transition',
        active ? 'border-brand-400 bg-brand-50 shadow-[0_0_0_3px_rgba(32,177,173,0.1)]' : 'border-navy-200 bg-surface hover:border-brand-200',
      )}
    >
      <span className={cn('text-[9.5px] font-bold uppercase tracking-wider', active ? 'text-brand-700' : 'text-navy-400')}>{weekday}</span>
      <span className={cn('mt-0.5 font-display text-lg font-extrabold leading-none', active ? 'text-brand-800' : 'text-navy-900')}>{dayNumber}</span>
      <span className="mt-0.5 text-[9.5px] font-semibold text-navy-400">{month}</span>
      <span className={cn('mt-1 text-[8.5px] font-semibold', active ? 'text-brand-600' : 'text-navy-300')}>{day.slots.length} slot{day.slots.length === 1 ? '' : 's'}</span>
    </button>
  );
}

function ReviewBlock({
  title,
  icon,
  onEdit,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-navy-100 bg-panel p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">
          {icon} {title}
        </p>
        <button type="button" onClick={onEdit} className="text-[10.5px] font-semibold text-brand-700 hover:text-brand-800">
          Edit
        </button>
      </div>
      {children}
    </div>
  );
}

function ReviewRow({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-navy-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-navy-800">{value || '—'}</dd>
    </div>
  );
}
