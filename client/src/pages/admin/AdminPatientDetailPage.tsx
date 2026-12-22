import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Edit3,
  FileText,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Field';
import { cityOptions } from '@/lib/cities';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { BookingStatusBadge } from '@/components/domain/StatusBadge';
import { ageFromDob, cn, formatDate, initials } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { AdminPatient } from '@/types';

type PatientRecord = AdminPatient & {
  bookings: Array<{
    id: string;
    reference: string;
    status: string;
    collection_date: string;
    window_label: string;
    created_at: string;
  }>;
  reports: Array<{
    id: string;
    version: number;
    file_name: string;
    published_at: string;
    reference: string;
  }>;
};

export default function AdminPatientDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const patientQuery = useQuery({
    queryKey: ['admin', 'patient', id],
    queryFn: () => api.admin.patients.get(id),
    enabled: Boolean(id),
  });

  if (patientQuery.isLoading) return <PageLoader label="Loading patient…" />;
  if (patientQuery.isError || !patientQuery.data) {
    return (
      <ErrorState
        title="Patient not found"
        message="This patient does not exist or could not be loaded."
        onRetry={() => void patientQuery.refetch()}
      />
    );
  }

  const patient = patientQuery.data.patient as PatientRecord;
  const age = ageFromDob(patient.date_of_birth);

  return (
    <div className="space-y-5">
      <button type="button" onClick={() => navigate('/admin/patients')} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to patients
      </button>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="surface overflow-hidden">
        <div className="relative border-b border-navy-100 bg-gradient-to-br from-ink-950 to-ink-800 px-5 py-6 sm:px-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_130%_at_85%_0%,rgba(32,177,173,0.28),transparent_60%)]" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-indigo-500 text-lg font-bold text-white ring-4 ring-white/10">
                {initials(patient.full_name)}
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-300">Patient record</p>
                <h1 className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-white sm:text-2xl">{patient.full_name}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/50">
                  <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {patient.email ?? '—'}</span>
                  <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {patient.phone ?? 'No phone'}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="grid grid-cols-3 gap-2">
                <HeaderStat label="Bookings" value={patient.bookings.length} />
                <HeaderStat label="Reports" value={patient.reports.length} />
                <HeaderStat label="Joined" value={formatDate(patient.created_at, 'MMM yy')} />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="border-white/20 bg-white/10 text-white hover:border-white/40 hover:bg-white/20"
                onClick={() => setEditing(true)}
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              >
                Edit details
              </Button>
            </div>
          </div>
        </div>
        <div className="grid gap-x-8 gap-y-3 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail icon={CalendarDays} label="Date of birth" value={patient.date_of_birth ? `${formatDate(patient.date_of_birth)}${age !== null ? ` · ${age} yrs` : ''}` : 'Not provided'} />
          <Detail icon={MapPin} label="City" value={patient.city ?? 'Not provided'} />
          <Detail icon={MapPin} label="Address" value={patient.address_line ?? 'Not provided'} />
          <Detail icon={ShieldCheck} label="Account status" value={patient.is_active ? 'Active' : 'Inactive'} />
        </div>
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <CalendarCheck2 className="h-4 w-4 text-brand-500" /> Recent bookings
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Latest 10 home collection requests</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/bookings')} rightIcon={<ArrowRight className="h-3 w-3" />}>
              All
            </Button>
          </div>
          {patient.bookings.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <CalendarCheck2 className="mx-auto h-6 w-6 text-navy-200" />
              <p className="mt-2 text-[12px] font-medium text-navy-500">No bookings for this patient yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-navy-100">
              {patient.bookings.map((booking) => (
                <button
                  key={booking.id}
                  type="button"
                  onClick={() => navigate(`/admin/bookings/${booking.id}`)}
                  className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-navy-50/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-navy-500">{booking.reference}</span>
                      <BookingStatusBadge status={booking.status as never} />
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-navy-600">
                      <CalendarDays className="h-3 w-3 text-navy-300" /> {formatDate(booking.collection_date)}
                      <span className="mx-1 text-navy-200">·</span>
                      <Clock3 className="h-3 w-3 text-navy-300" /> {booking.window_label}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-navy-300" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FileText className="h-4 w-4 text-brand-500" /> Published reports
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Latest 10 published report versions</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/reports')} rightIcon={<ArrowRight className="h-3 w-3" />}>
              All
            </Button>
          </div>
          {patient.reports.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <FileText className="mx-auto h-6 w-6 text-navy-200" />
              <p className="mt-2 text-[12px] font-medium text-navy-500">No published reports yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-navy-100">
              {patient.reports.map((report) => (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => navigate(`/admin/reports/${report.id}`)}
                  className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-navy-50/60"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-navy-900">{report.file_name}</p>
                    <p className="text-[9.5px] text-navy-400">
                      {report.reference} · v{report.version} · Published {formatDate(report.published_at)}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-navy-300" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-surface/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
        Patient contact details are shown only to authorised laboratory staff. Access is recorded in the audit log, and
        reports remain private to the patient except through this administrative view.
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => navigate('/admin/reports')} leftIcon={<FileText className="h-3.5 w-3.5" />}>
          Report pipeline
        </Button>
        <Button variant="outline" size="sm" onClick={() => navigate('/admin/audit')} leftIcon={<UserRound className="h-3.5 w-3.5" />}>
          Audit log
        </Button>
        <a href={`mailto:${patient.email ?? ''}`} className={cn(navButtonClass('outline', 'h-8 rounded-lg px-3 text-[11px]'), !patient.email && 'pointer-events-none opacity-50')}>
          <Mail className="h-3.5 w-3.5" /> Email patient
        </a>
      </div>

      <EditPatientDialog
        patient={patient}
        open={editing}
        onClose={() => setEditing(false)}
      />
    </div>
  );
}

function EditPatientDialog({
  patient,
  open,
  onClose,
}: {
  patient: PatientRecord;
  open: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setFullName(patient.full_name ?? '');
    setPhone(patient.phone ?? '');
    setDateOfBirth(patient.date_of_birth ?? '');
    setAddressLine(patient.address_line ?? '');
    setCity(patient.city ?? '');
    setEmergencyContact(patient.emergency_contact ?? '');
    setIsActive(patient.is_active);
  }, [open, patient]);

  const mutation = useMutation({
    mutationFn: () => {
      if (fullName.trim().length < 2) throw new Error('Enter the patient’s full name.');
      return api.admin.patients.update(patient.id, {
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        dateOfBirth: dateOfBirth || null,
        addressLine: addressLine.trim(),
        city: city.trim(),
        emergencyContact: emergencyContact.trim() || undefined,
        isActive,
      });
    },
    onSuccess: () => {
      toast.success('Patient updated', 'The changes were saved and recorded in the activity log.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'patient', patient.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'patients'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      onClose();
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : 'The patient could not be updated.'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit patient details"
      description="Authorised staff can correct contact details and account status. Changes are recorded in the audit log."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            loading={mutation.isPending}
            loadingText="Saving changes…"
            onClick={() => mutation.mutate()}
            leftIcon={<CheckCircle2 className="h-4 w-4" />}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{formError}</p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" required value={fullName} onChange={(event) => setFullName(event.target.value)} />
          <Input label="Phone number" value={phone} onChange={(event) => setPhone(event.target.value)} />
          <Input
            label="Date of birth"
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
          />
          <Input label="Emergency contact" value={emergencyContact} onChange={(event) => setEmergencyContact(event.target.value)} />
        </div>
        <Input label="Address" value={addressLine} onChange={(event) => setAddressLine(event.target.value)} />
        <Select label="City" value={city} onChange={(event) => setCity(event.target.value)}>
          <option value="">Select city</option>
          {cityOptions(city).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-panel px-3 py-2.5">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand-600"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
          <span className="text-[12px] font-medium text-navy-700">Account active (patient can sign in and book)</span>
        </label>
      </div>
    </Modal>
  );
}

function HeaderStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-center">
      <p className="font-display text-lg font-extrabold leading-none text-white">{value}</p>
      <p className="mt-1 text-[8.5px] font-bold uppercase tracking-wider text-white/40">{label}</p>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
      <div className="min-w-0">
        <p className="text-[9px] font-bold uppercase tracking-wider text-navy-300">{label}</p>
        <p className="mt-0.5 text-[11.5px] font-medium leading-relaxed text-navy-700">{value}</p>
      </div>
    </div>
  );
}
