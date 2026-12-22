import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  FileText,
  FlaskConical,
  LockKeyhole,
  MapPin,
  MessageSquare,
  Phone,
  Truck,
  Utensils,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Field';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/domain/StatusBadge';
import { BookingTimeline } from '@/components/domain/BookingTimeline';
import { cn, formatDate, formatDateTime, formatCurrency, formatTime, titleCase } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

export default function PatientBookingDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const justBooked = Boolean((location.state as { justBooked?: boolean } | null)?.justBooked);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');

  const bookingQuery = useQuery({
    queryKey: ['bookings', 'detail', id],
    queryFn: () => api.bookings.get(id),
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.bookings.cancel(id, reason.trim() || undefined),
    onSuccess: () => {
      toast.success('Booking cancelled');
      setCancelOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['patient'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => toast.error('Could not cancel booking', error instanceof Error ? error.message : undefined),
  });

  const initiatePaymentMutation = useMutation({
    mutationFn: () => api.payments.initiate(id),
    onSuccess: ({ payment }) => {
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      navigate(`/dashboard/payments/${payment.id}`);
    },
    onError: (error) =>
      toast.error('Could not start payment', error instanceof Error ? error.message : undefined),
  });

  if (bookingQuery.isLoading) return <PageLoader label="Loading booking…" />;

  if (bookingQuery.isError || !bookingQuery.data) {
    return (
      <ErrorState
        title="Booking not found"
        message="This booking does not exist or you do not have access to it."
        onRetry={() => void bookingQuery.refetch()}
      />
    );
  }

  const booking = bookingQuery.data.booking;
  const subtotal =
    booking.subtotal ?? booking.tests.reduce((sum, test) => sum + (test.price ?? 0), 0);
  const collectionFee = booking.home_collection_fee ?? 0;
  const total = booking.total ?? subtotal + collectionFee;
  const payment = booking.payment ?? null;
  const payableBookingStatuses = [
    'pending_review',
    'approved',
    'collector_assigned',
    'sample_collected',
    'received_at_lab',
    'processing',
  ];
  const canStartPayment = payableBookingStatuses.includes(booking.status);
  const canCancel = ['pending_review', 'approved'].includes(booking.status);
  const reports = booking.reports ?? [];
  const history = booking.history ?? [];

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => navigate('/dashboard/bookings')}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to my bookings
      </button>

      {justBooked && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-[13px] font-semibold text-emerald-900">Booking request submitted successfully</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-emerald-800/80">
              The laboratory will review request <span className="font-semibold">{booking.reference}</span> and notify you
              once it is approved and a collector is assigned. You can start your Easypaisa payment from the payment
              panel below.
            </p>
          </div>
        </motion.div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="surface overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-100 px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11.5px] font-bold tracking-wide text-navy-400">{booking.reference}</span>
                  <BookingStatusBadge status={booking.status} />
                </div>
                <h1 className="mt-2 text-lg font-extrabold tracking-[-0.02em] text-navy-950">
                  {formatDate(booking.collection_date)}
                </h1>
                <p className="mt-0.5 flex items-center gap-1 text-[12px] text-navy-500">
                  <Clock3 className="h-3 w-3 text-navy-300" /> {booking.window_label}
                </p>
              </div>
              <div className="flex gap-2">
                {canCancel && (
                  <Button variant="outline" size="sm" onClick={() => setCancelOpen(true)} leftIcon={<XCircle className="h-3.5 w-3.5" />}>
                    Cancel booking
                  </Button>
                )}
                <Link to="/booking" className={navButtonClass('primary', 'h-8 rounded-lg px-3 text-[11px]')}>
                  Book again
                </Link>
              </div>
            </div>

            <div className="px-5 py-5">
              <BookingTimeline status={booking.status} />
              <p className="mt-4 text-[12px] leading-relaxed text-navy-500">
                {booking.status === 'pending_review' &&
                  'Your request is awaiting laboratory review. You will be notified when it is approved.'}
                {booking.status === 'approved' &&
                  'Approved. A sample collector will be assigned to your visit shortly.'}
                {booking.status === 'collector_assigned' &&
                  `A collector has been assigned${booking.assigned_collector ? ` (${booking.assigned_collector})` : ''} for your selected window.`}
                {booking.status === 'report_ready' &&
                  'Your report has been published. Open it from the reports section below.'}
                {booking.status === 'completed' && 'This booking is complete. Your published reports remain available below.'}
                {['sample_collected', 'received_at_lab', 'processing'].includes(booking.status) &&
                  'Your sample is with the laboratory. Reports appear here once results are reviewed and published.'}
              </p>

              {booking.rejection_reason && booking.status === 'rejected' && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] text-rose-800">
                  <p className="font-semibold">Reason for declining</p>
                  <p className="mt-0.5 leading-relaxed">{booking.rejection_reason}</p>
                </div>
              )}
              {booking.cancellation_reason && booking.status === 'cancelled' && (
                <div className="mt-4 rounded-xl border border-navy-200 bg-navy-50 px-4 py-3 text-[12px] text-navy-700">
                  <p className="font-semibold">Cancellation reason</p>
                  <p className="mt-0.5 leading-relaxed">{booking.cancellation_reason}</p>
                </div>
              )}
            </div>
          </motion.div>

          {(canStartPayment || payment) && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.03 }}
              className="surface overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <Wallet className="h-4 w-4 text-brand-500" /> Easypaisa payment
                </h2>
                {payment && <PaymentStatusBadge status={payment.status} />}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Payable amount</p>
                  <p className="mt-0.5 text-[22px] font-extrabold tracking-[-0.03em] text-navy-950">
                    {formatCurrency(total)}
                  </p>
                  <p className="text-[10.5px] text-navy-400">
                    {formatCurrency(subtotal)} tests
                    {collectionFee > 0 ? ` + ${formatCurrency(collectionFee)} home collection` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {payment ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/dashboard/payments/${payment.id}`)}
                      leftIcon={<Wallet className="h-3.5 w-3.5" />}
                    >
                      {payment.status === 'unpaid' || payment.status === 'failed' || payment.status === 'rejected'
                        ? 'Complete payment'
                        : 'View payment'}
                    </Button>
                  ) : canStartPayment ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={initiatePaymentMutation.isPending}
                      loadingText="Starting payment…"
                      onClick={() => initiatePaymentMutation.mutate()}
                      leftIcon={<Wallet className="h-3.5 w-3.5" />}
                    >
                      Pay with Easypaisa
                    </Button>
                  ) : null}
                </div>
              </div>
              {payment?.status === 'pending_verification' && (
                <p className="border-t border-amber-100 bg-amber-50 px-5 py-2.5 text-[11px] font-medium text-amber-800">
                  Your transfer details are awaiting laboratory verification. Payment is never approved automatically.
                </p>
              )}
              {payment?.status === 'paid' && (
                <p className="border-t border-emerald-100 bg-emerald-50 px-5 py-2.5 text-[11px] font-medium text-emerald-800">
                  Payment verified. Your booking continues through the laboratory workflow.
                </p>
              )}
              {(payment?.status === 'rejected' || payment?.status === 'failed') && (
                <p className="border-t border-rose-100 bg-rose-50 px-5 py-2.5 text-[11px] font-medium text-rose-800">
                  {payment.rejection_reason ?? payment.failure_reason ?? 'This payment did not complete. Open it to try again.'}
                </p>
              )}
              {payment?.status === 'refund_pending' && (
                <p className="border-t border-indigo-100 bg-indigo-50 px-5 py-2.5 text-[11px] font-medium text-indigo-800">
                  This booking was closed after payment. A refund is pending and has not yet been confirmed.
                </p>
              )}
              {payment?.status === 'refunded' && (
                <p className="border-t border-cyan-100 bg-cyan-50 px-5 py-2.5 text-[11px] font-medium text-cyan-800">
                  Refund recorded{payment.refund_confirmed_reference ? ` · ${payment.refund_confirmed_reference}` : ''}.
                </p>
              )}
              {!payment && canStartPayment && (
                <p className="border-t border-navy-100 bg-navy-50/50 px-5 py-2.5 text-[11px] text-navy-500">
                  Transfer the exact amount to the SkyLab Easypaisa number, then submit the transaction ID for
                  manual verification.
                </p>
              )}
            </motion.div>
          )}

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FlaskConical className="h-4 w-4 text-brand-500" /> Selected tests
              </h2>
            </div>
            <div className="divide-y divide-navy-100">
              {booking.tests.map((test) => (
                <div key={test.test_id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-navy-900">{test.test_name}</p>
                    <p className="mt-0.5 text-[10.5px] text-navy-400">
                      {test.test_code} · {test.sample_type} · {test.category_name}
                    </p>
                    {test.preparation_instructions && (
                      <p className="mt-1 text-[10.5px] leading-relaxed text-amber-700">{test.preparation_instructions}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[12px] font-semibold text-navy-900">{formatCurrency(test.price)}</p>
                    {test.fasting_required && (
                      <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                        <Utensils className="h-2.5 w-2.5" /> Fasting
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 border-t border-navy-100 bg-navy-50/50 px-5 py-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-navy-400">Tests subtotal</p>
                <p className="text-[12px] font-semibold text-navy-700">{formatCurrency(subtotal)}</p>
              </div>
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-navy-400">Home collection fee</p>
                <p className="text-[12px] font-semibold text-navy-700">{formatCurrency(collectionFee)}</p>
              </div>
              <div className="flex items-center justify-between border-t border-navy-200 pt-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-500">Total payable</p>
                <p className="text-[15px] font-extrabold text-navy-900">{formatCurrency(total)}</p>
              </div>
            </div>
          </div>

          {reports.length > 0 && (
            <div className="surface overflow-hidden">
              <div className="border-b border-navy-100 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <FileText className="h-4 w-4 text-brand-500" /> Published reports
                </h2>
              </div>
              <div className="divide-y divide-navy-100">
                {reports.map((report) => (
                  <Link
                    key={report.id}
                    to={`/dashboard/reports/${report.id}`}
                    className="group flex items-center gap-3 px-5 py-3.5 transition hover:bg-brand-50/40"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-navy-900">{report.file_name}</span>
                      <span className="block text-[10.5px] text-navy-400">
                        Version {report.version} · Published {formatDate(report.published_at)}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-brand-600" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <ClipboardList className="h-4 w-4 text-brand-500" /> Status history
              </h2>
            </div>
            <div className="space-y-0 px-5 py-4">
              {history.length === 0 ? (
                <p className="text-[11.5px] text-navy-400">No status updates recorded yet.</p>
              ) : (
                history.map((entry, index) => (
                  <div key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < history.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-navy-100" />}
                    <span className="relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-brand-400 bg-surface" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <p className="text-[12px] font-semibold text-navy-900">{titleCase(entry.to_status)}</p>
                        <p className="text-[10px] text-navy-300">{formatDateTime(entry.created_at)}</p>
                      </div>
                      {entry.note && <p className="mt-0.5 text-[11px] leading-relaxed text-navy-500">{entry.note}</p>}
                      <p className="mt-0.5 text-[10px] text-navy-300">
                        {entry.actor_role === 'admin' ? 'Laboratory staff' : entry.actor_role === 'patient' ? 'You' : 'System'}
                        {entry.actor_name ? ` · ${entry.actor_name}` : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
          <div className="surface p-5">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-navy-400">Collection details</h2>
            <div className="mt-3 space-y-3.5">
              <InfoRow icon={CalendarDays} label="Date" value={formatDate(booking.collection_date)} />
              <InfoRow icon={Clock3} label="Window" value={`${formatTime(booking.window_start)} – ${formatTime(booking.window_end)}`} />
              <InfoRow icon={MapPin} label="Address" value={`${booking.address_line}, ${booking.city}`} />
              <InfoRow icon={Phone} label="Contact" value={booking.contact_phone} />
              {booking.assigned_collector && <InfoRow icon={Truck} label="Collector" value={booking.assigned_collector} />}
              {booking.emergency_contact && <InfoRow icon={Phone} label="Emergency" value={booking.emergency_contact} />}
            </div>
            {booking.notes && (
              <div className="mt-4 rounded-lg border border-navy-100 bg-panel p-3">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-navy-400">
                  <MessageSquare className="h-3 w-3" /> Notes
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-navy-600">{booking.notes}</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-navy-100 bg-surface p-4">
            <p className="text-[11.5px] font-semibold text-navy-900">Requested {formatDateTime(booking.created_at)}</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-navy-400">
              Booking details are visible to authorised laboratory staff only. Contact support if any information needs
              correcting before the visit.
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this booking?"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep booking</Button>
            <Button variant="danger" loading={cancelMutation.isPending} loadingText="Cancelling booking…" onClick={() => cancelMutation.mutate()}>
              Cancel booking
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[12px] leading-relaxed text-amber-900">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            Once collection is scheduled you can no longer cancel online. The laboratory will be notified immediately.
          </div>
          <Textarea
            label="Reason (optional)"
            placeholder="Let the laboratory know why you are cancelling…"
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className={cn('flex items-start gap-2.5')}>
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
      <div className="min-w-0">
        <p className="text-[9.5px] font-bold uppercase tracking-wider text-navy-300">{label}</p>
        <p className="mt-0.5 text-[11.5px] font-medium leading-relaxed text-navy-700">{value || '—'}</p>
      </div>
    </div>
  );
}
