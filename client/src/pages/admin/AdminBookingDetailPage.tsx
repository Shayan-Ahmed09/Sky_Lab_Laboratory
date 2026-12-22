import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  FlaskConical,
  History,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Save,
  Truck,
  UploadCloud,
  UserRound,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, LoadingMessage, PageLoader, ProgressBar } from '@/components/ui/Feedback';
import { BookingStatusBadge, PaymentStatusBadge, ReportStatusBadge } from '@/components/domain/StatusBadge';
import { BookingTimeline } from '@/components/domain/BookingTimeline';
import {
  BOOKING_STATUS_META,
  cn,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatWindow,
  titleCase,
  ageFromDob,
} from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { BookingStatus } from '@/types';

const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending_review: ['approved', 'rejected', 'cancelled'],
  approved: [
    'collector_assigned',
    'sample_collected',
    'received_at_lab',
    'processing',
    'report_ready',
    'completed',
    'cancelled',
  ],
  collector_assigned: ['sample_collected', 'received_at_lab', 'processing', 'report_ready', 'completed', 'cancelled'],
  sample_collected: ['received_at_lab', 'processing', 'report_ready', 'completed', 'cancelled'],
  received_at_lab: ['processing', 'report_ready', 'completed', 'cancelled'],
  processing: ['report_ready', 'completed', 'cancelled'],
  report_ready: ['completed', 'cancelled'],
  completed: [],
  rejected: [],
  cancelled: [],
};

/** Forward order used for the one-click "Next step" action. */
const WORKFLOW_ORDER: BookingStatus[] = [
  'approved',
  'collector_assigned',
  'sample_collected',
  'received_at_lab',
  'processing',
  'report_ready',
  'completed',
];

type ModalKind = 'approve' | 'reject' | 'reschedule' | 'collector' | 'cancel' | 'complete' | 'upload' | null;

export default function AdminBookingDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [modal, setModal] = useState<ModalKind>(null);
  const [collector, setCollector] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [slotDate, setSlotDate] = useState<string | null>(null);
  const [slotId, setSlotId] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const bookingQuery = useQuery({
    queryKey: ['admin', 'booking', id],
    queryFn: () => api.admin.bookings.get(id),
    enabled: Boolean(id),
  });

  const availabilityQuery = useQuery({
    queryKey: ['availability', 21],
    queryFn: () => api.tests.availability(21),
    enabled: modal === 'reschedule',
  });

  const booking = bookingQuery.data?.booking;

  useEffect(() => {
    if (booking) setAdminNotes(booking.admin_notes ?? '');
  }, [booking]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'booking', id] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const actionMutation = useMutation({
    mutationFn: async (action: string) => {
      if (!booking) return;
      switch (action) {
        case 'approve':
          return api.admin.bookings.approve(booking.id, { collector: collector.trim() || undefined, note: note.trim() || undefined });
        case 'reject':
          return api.admin.bookings.reject(booking.id, reason.trim());
        case 'collector':
          return api.admin.bookings.assignCollector(booking.id, collector.trim());
        case 'cancel':
          return api.admin.bookings.updateStatus(booking.id, { status: 'cancelled', cancellationReason: reason.trim() });
        case 'reschedule':
          return api.admin.bookings.reschedule(booking.id, slotId, note.trim() || undefined);
        default:
          return api.admin.bookings.updateStatus(booking.id, { status: action, note: note.trim() || undefined });
      }
    },
    onSuccess: () => {
      toast.success('Booking updated');
      invalidate();
      setModal(null);
      setCollector('');
      setNote('');
      setReason('');
      setSlotId('');
    },
    onError: (error) => toast.error('Action failed', error instanceof Error ? error.message : undefined),
  });

  const notesMutation = useMutation({
    mutationFn: () => api.admin.bookings.notes(id, adminNotes.trim()),
    onSuccess: () => {
      toast.success('Internal notes saved');
      invalidate();
    },
    onError: (error) => toast.error('Could not save notes', error instanceof Error ? error.message : undefined),
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!file || !booking) throw new Error('Choose a file first.');
      setUploadProgress(0);
      return api.admin.bookings.uploadReport(booking.id, file, setUploadProgress);
    },
    onSuccess: ({ report }) => {
      toast.success('Report uploaded', 'Enter structured results, then review and publish.');
      setModal(null);
      setFile(null);
      setUploadProgress(0);
      invalidate();
      navigate(`/admin/reports/${report.id}`);
    },
    onError: (error) => {
      setUploadProgress(0);
      toast.error('Upload failed', error instanceof Error ? error.message : undefined);
    },
  });

  const availableDays = availabilityQuery.data?.days ?? [];
  const activeDay = availableDays.find((day) => day.date === slotDate) ?? availableDays[0];
  const allowedNext = booking ? TRANSITIONS[booking.status] : [];
  const nextStatus = allowedNext.length
    ? WORKFLOW_ORDER.find((status) => allowedNext.includes(status)) ?? null
    : null;
  const skipStatuses =
    booking?.status === 'pending_review' || !nextStatus
      ? []
      : WORKFLOW_ORDER.filter((status) => allowedNext.includes(status) && status !== nextStatus);

  const runStatus = (status: BookingStatus) => {
    if (status === 'approved') {
      setModal('approve');
      setCollector('');
      setNote('');
      return;
    }
    if (status === 'collector_assigned') {
      setCollector('');
      setModal('collector');
      return;
    }
    if (status === 'completed') {
      setModal('complete');
      setNote('');
      return;
    }
    actionMutation.mutate(status);
  };

  const reports = booking?.reports ?? [];
  const draftReport = reports.find((report) => !['published', 'superseded'].includes(report.status));
  const payment = booking?.payment ?? null;
  const testsSubtotal =
    booking?.subtotal ?? (booking?.tests ?? []).reduce((sum, test) => sum + (test.price ?? 0), 0);
  const collectionFee = booking?.home_collection_fee ?? 0;
  const payableTotal = booking?.total ?? testsSubtotal + collectionFee;

  const pickFile = (selected: File | null) => {
    setFileError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    const allowed = ['application/pdf', 'image/png', 'image/jpeg'];
    if (!allowed.includes(selected.type)) {
      setFileError('Choose a PDF, PNG or JPEG file.');
      setFile(null);
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setFileError('The file must be 10 MB or smaller.');
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const age = ageFromDob(booking?.date_of_birth);

  if (bookingQuery.isLoading) return <PageLoader label="Loading booking…" />;

  if (bookingQuery.isError || !booking) {
    return (
      <ErrorState
        title="Booking not found"
        message="This booking does not exist or could not be loaded."
        onRetry={() => void bookingQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={() => navigate('/admin/bookings')} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to bookings
      </button>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="surface overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-100 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11.5px] font-bold tracking-wide text-navy-500">{booking.reference}</span>
              <BookingStatusBadge status={booking.status} />
            </div>
            <h1 className="mt-2 text-lg font-extrabold tracking-[-0.02em] text-navy-950">{booking.patient_name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-navy-400">
              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatDate(booking.collection_date)}</span>
              <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> {booking.window_label}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {booking.city}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {booking.status === 'pending_review' ? (
              <>
                <Button size="sm" variant="primary" onClick={() => { setModal('approve'); setCollector(''); setNote(''); }} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" className="text-rose-600" onClick={() => { setModal('reject'); setReason(''); }} leftIcon={<XCircle className="h-3.5 w-3.5" />}>
                  Decline
                </Button>
              </>
            ) : nextStatus ? (
              <Button
                size="sm"
                variant="primary"
                loading={actionMutation.isPending}
                loadingText="Updating status…"
                onClick={() => runStatus(nextStatus)}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Next: {BOOKING_STATUS_META[nextStatus].label}
              </Button>
            ) : null}
            {booking.status !== 'cancelled' && booking.status !== 'rejected' && (
              <Button size="sm" variant="outline" onClick={() => { setModal('reschedule'); setSlotId(''); setNote(''); }} leftIcon={<CalendarDays className="h-3.5 w-3.5" />}>
                Reschedule
              </Button>
            )}
            {!['completed', 'cancelled', 'rejected'].includes(booking.status) && nextStatus !== 'collector_assigned' && (
              <Button size="sm" variant="outline" onClick={() => { setCollector(''); setModal('collector'); }} leftIcon={<Truck className="h-3.5 w-3.5" />}>
                Collector
              </Button>
            )}
            {!['cancelled', 'rejected'].includes(booking.status) && (
              <Button size="sm" variant="outline" onClick={() => { setModal('upload'); setFile(null); setFileError(null); }} leftIcon={<UploadCloud className="h-3.5 w-3.5" />}>
                Upload report
              </Button>
            )}
          </div>
        </div>
        <div className="px-5 py-4">
          <BookingTimeline status={booking.status} />
        </div>
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FlaskConical className="h-4 w-4 text-brand-500" /> Requested tests
              </h2>
            </div>
            <div className="divide-y divide-navy-100">
              {booking.tests.map((test) => (
                <div key={test.test_id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-navy-900">{test.test_name}</p>
                    <p className="text-[10px] text-navy-400">{test.test_code} · {test.sample_type} · {test.category_name}</p>
                  </div>
                  <p className="shrink-0 text-[12px] font-semibold text-navy-700">{formatCurrency(test.price)}</p>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-navy-100 bg-navy-50/50 px-5 py-3">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-navy-400">
                {booking.tests.length} tests · total payable
              </p>
              <p className="text-[15px] font-extrabold text-navy-900">{formatCurrency(payableTotal)}</p>
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <Wallet className="h-4 w-4 text-brand-500" /> Payment
              </h2>
              {payment ? <PaymentStatusBadge status={payment.status} /> : (
                <span className="text-[10px] font-bold uppercase tracking-wider text-navy-300">Not initiated</span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Amount</p>
                <p className="mt-0.5 text-[17px] font-extrabold text-navy-950">{formatCurrency(payment?.amount ?? payableTotal)}</p>
                <p className="text-[10.5px] text-navy-400">
                  {payment
                    ? `${payment.payment_mode === 'gateway' ? 'Gateway' : 'Manual'} · ${payment.payment_reference}`
                    : `${formatCurrency(testsSubtotal)} tests + ${formatCurrency(collectionFee)} collection fee`}
                </p>
              </div>
              {payment ? (
                <Link
                  to={`/admin/payments/${payment.id}`}
                  className={navButtonClass('outline', 'h-9 rounded-lg px-3 text-[11px]')}
                >
                  Open payment
                </Link>
              ) : (
                <span className="text-[11px] text-navy-400">The patient has not started checkout yet.</span>
              )}
            </div>
            {payment?.status === 'pending_verification' && (
              <p className="border-t border-amber-100 bg-amber-50 px-5 py-2.5 text-[10.5px] font-medium text-amber-800">
                Manual evidence submitted — verify the transaction against the Easypaisa statement.
              </p>
            )}
            {payment?.status === 'refund_pending' && (
              <p className="border-t border-indigo-100 bg-indigo-50 px-5 py-2.5 text-[10.5px] font-medium text-indigo-800">
                Refund pending — record the confirmation reference once the refund is actually completed.
              </p>
            )}
          </div>

          <div className="surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FileText className="h-4 w-4 text-brand-500" /> Reports
              </h2>
              <Button size="sm" variant="outline" onClick={() => { setModal('upload'); setFile(null); }} leftIcon={<Plus className="h-3.5 w-3.5" />} disabled={Boolean(draftReport)}>
                New version
              </Button>
            </div>
            {reports.length === 0 ? (
              <EmptyState icon={<FileText className="h-5 w-5" />} title="No report uploaded" description="Upload the laboratory report file to begin the review and publication workflow." className="py-10" />
            ) : (
              <div className="divide-y divide-navy-100">
                {reports.map((report) => (
                  <Link key={report.id} to={`/admin/reports/${report.id}`} className="group flex items-center gap-3 px-5 py-3.5 transition hover:bg-navy-50/60">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-500">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[12px] font-semibold text-navy-900">{report.file_name}</span>
                        <ReportStatusBadge status={report.status} />
                      </span>
                      <span className="mt-0.5 block text-[10px] text-navy-400">
                        v{report.version} · {report.published_at ? `Published ${formatDate(report.published_at)}` : 'Draft'} · {report.status.replace(/_/g, ' ')}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-brand-600" />
                  </Link>
                ))}
              </div>
            )}
            {draftReport && (
              <p className="border-t border-navy-100 bg-amber-50/60 px-5 py-2.5 text-[10.5px] text-amber-800">
                A draft report is in progress. Publish or continue editing it before uploading a new version.
              </p>
            )}
          </div>

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <History className="h-4 w-4 text-brand-500" /> Status history
              </h2>
            </div>
            <div className="px-5 py-4">
              {(booking.history ?? []).length === 0 ? (
                <p className="text-[11.5px] text-navy-400">No history recorded.</p>
              ) : (
                (booking.history ?? []).map((entry, index, all) => (
                  <div key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < all.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-navy-100" />}
                    <span className="relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-brand-400 bg-surface" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <p className="text-[12px] font-semibold text-navy-900">{titleCase(entry.to_status)}</p>
                        <p className="text-[10px] text-navy-300">{formatDateTime(entry.created_at)}</p>
                      </div>
                      {entry.note && <p className="mt-0.5 text-[11px] text-navy-500">{entry.note}</p>}
                      <p className="mt-0.5 text-[10px] text-navy-300">{entry.actor_role ?? 'system'}{entry.actor_name ? ` · ${entry.actor_name}` : ''}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <UserRound className="h-3.5 w-3.5" /> Patient & collection
            </h2>
            <div className="mt-3 space-y-3">
              <Info label="Patient" value={booking.patient_name} />
              <Info label="Email" value={booking.patient_email ?? '—'} />
              <Info label="Phone" value={booking.contact_phone} icon={Phone} />
              <Info label="Date of birth" value={booking.date_of_birth ? `${formatDate(booking.date_of_birth)}${age !== null ? ` · ${age} yrs` : ''}` : '—'} />
              <Info label="Address" value={`${booking.address_line}, ${booking.city}`} />
              <Info label="Emergency contact" value={booking.emergency_contact ?? '—'} />
              <Info label="Collector" value={booking.assigned_collector ?? 'Not assigned'} icon={Truck} />
            </div>
            {booking.notes && (
              <div className="mt-4 rounded-lg border border-navy-100 bg-panel p-3">
                <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-navy-400">
                  <MessageSquare className="h-3 w-3" /> Patient notes
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-navy-600">{booking.notes}</p>
              </div>
            )}
          </div>

          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <ClipboardList className="h-3.5 w-3.5" /> Workflow
            </h2>
            <p className="mt-2 text-[10.5px] leading-relaxed text-navy-400">
              Current: <span className="font-semibold text-navy-700">{BOOKING_STATUS_META[booking.status].label}</span>
            </p>
            {booking.status === 'pending_review' ? (
              <div className="mt-3 space-y-1.5">
                <button
                  type="button"
                  onClick={() => { setModal('approve'); setCollector(''); setNote(''); }}
                  className="flex w-full items-center justify-between rounded-lg bg-brand-500 px-3 py-2 text-[11.5px] font-semibold text-white transition hover:bg-brand-600"
                >
                  Approve booking
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : nextStatus ? (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={actionMutation.isPending}
                  onClick={() => runStatus(nextStatus)}
                  className="flex w-full items-center justify-between rounded-lg bg-brand-500 px-3 py-2 text-[11.5px] font-semibold text-white transition hover:bg-brand-600 disabled:opacity-50"
                >
                  Next: {BOOKING_STATUS_META[nextStatus].label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {skipStatuses.length > 0 && (
                  <div className="mt-3">
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-navy-300">Skip to</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {skipStatuses.map((status) => (
                        <button
                          key={status}
                          type="button"
                          disabled={actionMutation.isPending}
                          onClick={() => runStatus(status)}
                          className="rounded-md border border-navy-200 bg-surface px-2 py-1 text-[10px] font-semibold text-navy-600 transition hover:border-brand-300 hover:bg-brand-50/50 disabled:opacity-50"
                        >
                          {BOOKING_STATUS_META[status].label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-[10.5px] text-navy-400">No further status transitions are available.</p>
            )}
            {!['completed', 'cancelled', 'rejected'].includes(booking.status) && (
              <button
                type="button"
                onClick={() => { setModal('cancel'); setReason(''); }}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                <XCircle className="h-3.5 w-3.5" /> Cancel booking
              </button>
            )}
          </div>

          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <MessageSquare className="h-3.5 w-3.5" /> Internal notes
            </h2>
            <p className="mt-1.5 text-[10px] text-navy-400">Visible to administrators only. Never shown to patients.</p>
            <Textarea
              className="mt-2 min-h-[90px] text-[12px]"
              value={adminNotes}
              maxLength={2000}
              onChange={(event) => setAdminNotes(event.target.value)}
              placeholder="Operational notes for laboratory staff…"
            />
            <Button
              size="sm"
              variant="outline"
              className="mt-2 w-full"
              loading={notesMutation.isPending}
              loadingText="Saving notes…"
              disabled={adminNotes === (booking.admin_notes ?? '')}
              onClick={() => notesMutation.mutate()}
              leftIcon={<Save className="h-3.5 w-3.5" />}
            >
              Save notes
            </Button>
          </div>

          <div className="rounded-xl border border-navy-100 bg-surface p-4 text-[10.5px] leading-relaxed text-navy-400">
            Submitted {formatDateTime(booking.created_at)}
            {booking.approved_at ? ` · Approved ${formatDateTime(booking.approved_at)}` : ''}
            {booking.completed_at ? ` · Completed ${formatDateTime(booking.completed_at)}` : ''}
          </div>
        </aside>
      </div>

      {/* Approve */}
      <Modal
        open={modal === 'approve'}
        onClose={() => setModal(null)}
        title="Approve booking"
        description="Approve the request and optionally assign a collector immediately."
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="secondary" loading={actionMutation.isPending} loadingText="Approving…" onClick={() => actionMutation.mutate('approve')} leftIcon={<CheckCircle2 className="h-4 w-4" />}>
              Approve booking
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label="Assign collector (optional)" value={collector} onChange={(event) => setCollector(event.target.value)} placeholder="e.g. Imran Yousaf" />
          <Textarea label="Note (optional)" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Internal approval note…" />
          <p className="rounded-lg bg-navy-50 px-3 py-2 text-[10.5px] text-navy-500">
            Approving notifies the patient. A collector can be assigned later from the workflow panel.
          </p>
        </div>
      </Modal>

      {/* Reject */}
      <Modal
        open={modal === 'reject'}
        onClose={() => setModal(null)}
        title="Decline booking"
        description="Provide a reason. The patient will be notified."
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="danger" loading={actionMutation.isPending} loadingText="Declining…" disabled={reason.trim().length < 5} onClick={() => actionMutation.mutate('reject')}>
              Decline request
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Textarea label="Reason" required value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this request cannot be accepted…" />
          <p className="flex items-start gap-1.5 text-[10.5px] text-rose-600"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> This action is final and cannot be undone.</p>
        </div>
      </Modal>

      {/* Reschedule */}
      <Modal
        open={modal === 'reschedule'}
        onClose={() => setModal(null)}
        title="Reschedule collection"
        description="Choose an available collection window."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="secondary" loading={actionMutation.isPending} loadingText="Moving booking…" disabled={!slotId} onClick={() => actionMutation.mutate('reschedule')} leftIcon={<CalendarDays className="h-4 w-4" />}>
              Move booking
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
            {availableDays.map((day) => (
              <button
                key={day.date}
                type="button"
                onClick={() => { setSlotDate(day.date); setSlotId(''); }}
                className={cn(
                  'flex w-[70px] shrink-0 flex-col items-center rounded-xl border py-2 transition',
                  activeDay?.date === day.date ? 'border-brand-400 bg-brand-50' : 'border-navy-200 bg-surface hover:border-brand-200',
                )}
              >
                <span className="text-[9px] font-bold uppercase text-navy-400">{new Date(`${day.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                <span className="font-display text-base font-extrabold text-navy-900">{new Date(`${day.date}T00:00:00`).getDate()}</span>
                <span className="text-[8.5px] text-navy-400">{new Date(`${day.date}T00:00:00`).toLocaleDateString('en-GB', { month: 'short' })}</span>
              </button>
            ))}
          </div>
          {availabilityQuery.isLoading ? (
            <LoadingMessage label="Loading available collection windows…" />
          ) : availableDays.length === 0 ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">No collection windows are currently available.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {activeDay?.slots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setSlotId(slot.id)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition',
                    slotId === slot.id ? 'border-brand-400 bg-brand-50' : 'border-navy-200 bg-surface hover:border-brand-200',
                  )}
                >
                  <p className="text-[12px] font-semibold text-navy-900">{slot.label}</p>
                  <p className="text-[10.5px] text-navy-500">{formatWindow(slot.start_time, slot.end_time)}</p>
                  <p className="mt-1 text-[9.5px] font-semibold text-emerald-600">{slot.available} place{slot.available === 1 ? '' : 's'} left</p>
                </button>
              ))}
            </div>
          )}
          <Textarea label="Note (optional)" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Explain the new collection window to the patient…" />
        </div>
      </Modal>

      {/* Collector */}
      <Modal
        open={modal === 'collector'}
        onClose={() => setModal(null)}
        title="Assign collector"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="secondary" loading={actionMutation.isPending} loadingText="Assigning…" disabled={collector.trim().length < 2} onClick={() => actionMutation.mutate('collector')} leftIcon={<Truck className="h-4 w-4" />}>
              Assign
            </Button>
          </>
        }
      >
        <Input label="Collector name" value={collector} onChange={(event) => setCollector(event.target.value)} placeholder="e.g. Imran Yousaf" autoFocus />
      </Modal>

      {/* Cancel */}
      <Modal
        open={modal === 'cancel'}
        onClose={() => setModal(null)}
        title="Cancel booking"
        description="The patient will be notified with this reason."
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)}>Back</Button>
            <Button variant="danger" loading={actionMutation.isPending} loadingText="Cancelling…" disabled={reason.trim().length < 5} onClick={() => actionMutation.mutate('cancel')}>
              Cancel booking
            </Button>
          </>
        }
      >
        <Textarea label="Cancellation reason" required value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="Reason shown to the patient…" />
      </Modal>

      {/* Complete */}
      <Modal
        open={modal === 'complete'}
        onClose={() => {
          if (!actionMutation.isPending) setModal(null);
        }}
        title="Mark booking as completed?"
        description="Confirm the collection visit and report handover are finished."
        footer={
          <>
            <Button variant="outline" disabled={actionMutation.isPending} onClick={() => setModal(null)}>
              Back
            </Button>
            <Button
              variant="secondary"
              loading={actionMutation.isPending}
              loadingText="Completing…"
              onClick={() => actionMutation.mutate('completed')}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Mark completed
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="rounded-lg bg-navy-50 px-3 py-2.5 text-[11px] leading-relaxed text-navy-600">
            Completing notifies the patient and closes the booking. This is a final status and cannot be reopened from
            the workflow panel.
          </p>
          <Textarea label="Completion note (optional)" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Internal note recorded in the booking history…" />
        </div>
      </Modal>

      {/* Upload */}
      <Modal
        open={modal === 'upload'}
        onClose={() => {
          if (!uploadMutation.isPending) setModal(null);
        }}
        title="Upload laboratory report"
        description="PDF, PNG or JPEG up to 10 MB. Files are stored privately."
        footer={
          <>
            <Button variant="outline" disabled={uploadMutation.isPending} onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="secondary" loading={uploadMutation.isPending} disabled={!file} onClick={() => uploadMutation.mutate()} leftIcon={<UploadCloud className="h-4 w-4" />}>
              {uploadMutation.isPending ? `Uploading ${uploadProgress}%` : 'Upload report'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <label
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition',
              file ? 'border-brand-300 bg-brand-50/50' : 'border-navy-200 bg-panel hover:border-brand-300 hover:bg-brand-50/30',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              className="sr-only"
              onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
            />
            {file ? (
              <>
                <FileCheck2 className="h-8 w-8 text-brand-600" />
                <p className="mt-2 text-[12.5px] font-semibold text-navy-900">{file.name}</p>
                <p className="text-[10.5px] text-navy-400">{(file.size / 1024).toFixed(0)} KB · {file.type}</p>
                <button type="button" className="mt-2 text-[10.5px] font-semibold text-brand-700" onClick={(event) => { event.preventDefault(); fileInputRef.current?.click(); }}>
                  Choose a different file
                </button>
              </>
            ) : (
              <>
                <UploadCloud className="h-8 w-8 text-navy-300" />
                <p className="mt-2 text-[12.5px] font-semibold text-navy-700">Choose a report file</p>
                <p className="mt-0.5 text-[10.5px] text-navy-400">PDF, PNG or JPEG · maximum 10 MB</p>
              </>
            )}
          </label>
          {fileError && <p className="error-text">{fileError}</p>}
          {uploadMutation.isPending && (
            <ProgressBar value={uploadProgress} label="Uploading report file…" />
          )}
          <p className="rounded-lg bg-navy-50 px-3 py-2 text-[10.5px] leading-relaxed text-navy-500">
            After upload you can enter structured result values and publish the report to the patient.
          </p>
        </div>
      </Modal>
    </div>
  );
}

function Info({ label, value, icon: Icon }: { label: string; value: string; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-navy-300">
        {Icon && <Icon className="h-2.5 w-2.5" />} {label}
      </p>
      <p className="mt-0.5 text-[11.5px] font-medium leading-relaxed text-navy-700">{value || '—'}</p>
    </div>
  );
}
