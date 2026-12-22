import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileImage,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserRound,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Field';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { PaymentStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatCurrency, formatDate, formatDateTime, formatTime, titleCase } from '@/lib/utils';

type ActionKind = 'verify' | 'reject' | 'refund' | 'refund-complete' | null;

export default function AdminPaymentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [action, setAction] = useState<ActionKind>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [confirmationReference, setConfirmationReference] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const paymentQuery = useQuery({
    queryKey: ['admin', 'payments', 'detail', id],
    queryFn: () => api.admin.payments.get(id),
    enabled: Boolean(id),
    refetchInterval: 20000,
  });

  const configQuery = useQuery({ queryKey: ['config'], queryFn: () => api.config() });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
    void queryClient.invalidateQueries({ queryKey: ['payments'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const closeModal = () => {
    setAction(null);
    setReason('');
    setNote('');
    setConfirmationReference('');
    setFormError(null);
  };

  const verifyMutation = useMutation({
    mutationFn: () => api.admin.payments.verify(id, note.trim() || undefined),
    onSuccess: () => {
      toast.success('Payment verified', 'The patient has been notified and the audit log updated.');
      closeModal();
      invalidate();
    },
    onError: (error) => toast.error('Could not verify payment', error instanceof Error ? error.message : undefined),
  });

  const rejectMutation = useMutation({
    mutationFn: () => api.admin.payments.reject(id, reason.trim()),
    onSuccess: () => {
      toast.success('Payment rejected', 'The patient can correct the details and submit again.');
      closeModal();
      invalidate();
    },
    onError: (error) => toast.error('Could not reject payment', error instanceof Error ? error.message : undefined),
  });

  const refundMutation = useMutation({
    mutationFn: () => api.admin.payments.requestRefund(id, reason.trim()),
    onSuccess: () => {
      toast.success('Refund request recorded', 'The payment is now refund pending until completion is confirmed.');
      closeModal();
      invalidate();
    },
    onError: (error) => toast.error('Could not request refund', error instanceof Error ? error.message : undefined),
  });

  const completeRefundMutation = useMutation({
    mutationFn: () => api.admin.payments.completeRefund(id, confirmationReference.trim(), note.trim() || undefined),
    onSuccess: () => {
      toast.success('Refund recorded', 'A confirmation reference was stored and the patient notified.');
      closeModal();
      invalidate();
    },
    onError: (error) => toast.error('Could not record refund', error instanceof Error ? error.message : undefined),
  });

  const gatewayMutation = useMutation({
    mutationFn: () => api.admin.payments.gatewayStatus(id),
    onSuccess: (result) => {
      toast.success('Gateway status checked', `Provider status: ${titleCase(String(result.status))}.`);
      invalidate();
    },
    onError: (error) =>
      toast.error('Could not check gateway status', error instanceof Error ? error.message : undefined),
  });

  const openReceipt = async () => {
    try {
      const link = await api.admin.payments.receipt(id);
      window.open(link.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      toast.error('Could not open receipt', error instanceof Error ? error.message : undefined);
    }
  };

  if (paymentQuery.isLoading) return <PageLoader label="Loading payment…" />;
  if (paymentQuery.isError || !paymentQuery.data) {
    return (
      <ErrorState
        title="Payment not found"
        message="This payment record could not be loaded."
        onRetry={() => void paymentQuery.refetch()}
      />
    );
  }

  const payment = paymentQuery.data.payment;
  const tests = payment.tests ?? [];
  const subtotal = tests.reduce((sum, test) => sum + (test.price ?? 0), 0);
  const fee = Math.max(0, payment.amount - subtotal);
  const gatewayConfigured = configQuery.data?.payment?.gatewayConfigured ?? false;
  const canVerify = payment.status === 'pending_verification' && payment.payment_mode === 'manual';
  const canReject = payment.status === 'pending_verification' && payment.payment_mode === 'manual';
  const canRefund = payment.status === 'paid';
  const canCompleteRefund = payment.status === 'refund_pending';
  const canCheckGateway = payment.payment_mode === 'gateway';

  const submitAction = () => {
    setFormError(null);
    if (action === 'reject' && reason.trim().length < 3) {
      setFormError('Provide a reason with at least 3 characters.');
      return;
    }
    if (action === 'refund' && reason.trim().length < 5) {
      setFormError('Provide a refund reason with at least 5 characters.');
      return;
    }
    if (action === 'refund-complete' && confirmationReference.trim().length < 3) {
      setFormError('Enter the refund confirmation reference from Easypaisa.');
      return;
    }
    if (action === 'verify') verifyMutation.mutate();
    if (action === 'reject') rejectMutation.mutate();
    if (action === 'refund') refundMutation.mutate();
    if (action === 'refund-complete') completeRefundMutation.mutate();
  };

  const busy =
    verifyMutation.isPending ||
    rejectMutation.isPending ||
    refundMutation.isPending ||
    completeRefundMutation.isPending;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => navigate('/admin/payments')}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to payments
      </button>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12px] font-bold tracking-wide text-navy-500">
              {payment.payment_reference}
            </span>
            <PaymentStatusBadge status={payment.status} />
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider',
                payment.payment_mode === 'gateway' ? 'bg-indigo-50 text-indigo-600' : 'bg-navy-100 text-navy-500',
              )}
            >
              {payment.payment_mode}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">
            {formatCurrency(payment.amount)} {payment.currency}
          </h1>
          <p className="mt-1 text-[12px] text-navy-500">
            Booking{' '}
            <Link to={`/admin/bookings/${payment.booking_id}`} className="font-semibold text-brand-700 hover:underline">
              {payment.booking_reference ?? payment.booking_id}
            </Link>{' '}
            · created {formatDateTime(payment.created_at)}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <Wallet className="h-4 w-4 text-brand-500" /> Payment summary
              </h2>
            </div>
            <dl className="divide-y divide-navy-100 text-[12px]">
              <Row label="Method" value={`Easypaisa · ${payment.payment_mode === 'gateway' ? 'gateway' : 'manual transfer'}`} />
              <Row label="Tests subtotal" value={formatCurrency(subtotal)} />
              <Row label="Home collection fee" value={formatCurrency(fee)} />
              <Row label="Total charged" value={formatCurrency(payment.amount)} strong />
              <Row label="Submitted transaction ID" value={payment.submitted_transaction_reference ?? '—'} mono />
              <Row label="Provider transaction ID" value={payment.provider_transaction_id ?? '—'} mono />
              <Row label="Submitted at" value={formatDateTime(payment.submitted_at)} />
              <Row
                label="Verified by"
                value={
                  payment.verified_by_name
                    ? `${payment.verified_by_name}${payment.verified_at ? ` · ${formatDateTime(payment.verified_at)}` : ''}`
                    : payment.verified_at
                      ? `Provider callback · ${formatDateTime(payment.verified_at)}`
                      : '—'
                }
              />
              {payment.rejection_reason && <Row label="Rejection reason" value={payment.rejection_reason} danger />}
              {payment.failure_reason && <Row label="Failure reason" value={payment.failure_reason} danger />}
              {payment.refund_reason && <Row label="Refund reason" value={payment.refund_reason} />}
              {payment.refund_requested_at && <Row label="Refund requested" value={formatDateTime(payment.refund_requested_at)} />}
              {payment.refund_confirmed_reference && (
                <Row label="Refund confirmation" value={payment.refund_confirmed_reference} mono />
              )}
              {payment.refunded_at && <Row label="Refunded at" value={formatDateTime(payment.refunded_at)} />}
            </dl>
          </motion.div>

          <div className="surface overflow-hidden">
            <div className="border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <UserRound className="h-4 w-4 text-brand-500" /> Patient &amp; collection
              </h2>
            </div>
            <div className="grid gap-3 px-5 py-4 text-[12px] sm:grid-cols-2">
              <InfoLine icon={UserRound} label="Patient" value={payment.patient_name ?? payment.patient_profile_name ?? '—'} />
              <InfoLine icon={Phone} label="Contact" value={payment.contact_phone ?? '—'} />
              <InfoLine icon={MapPin} label="Address" value={[payment.address_line, payment.city].filter(Boolean).join(', ') || '—'} />
              <InfoLine
                icon={CalendarDays}
                label="Collection"
                value={
                  payment.collection_date
                    ? `${formatDate(payment.collection_date)}${payment.window_label ? ` · ${payment.window_label}` : ''}`
                    : '—'
                }
              />
              <InfoLine icon={Smartphone} label="Email" value={payment.patient_email ?? '—'} />
              <InfoLine icon={BadgeCheck} label="Booking status" value={payment.booking_status ? titleCase(payment.booking_status) : '—'} />
            </div>
          </div>

          <div className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FileImage className="h-4 w-4 text-brand-500" /> Submitted evidence
              </h2>
              {payment.receipt_available && (
                <Button variant="outline" size="sm" onClick={() => void openReceipt()} leftIcon={<FileImage className="h-3.5 w-3.5" />}>
                  Open private receipt
                </Button>
              )}
            </div>
            <div className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-navy-500">
                <span className="font-semibold text-navy-800">Transaction ID:</span>
                <span className="font-mono">{payment.submitted_transaction_reference ?? 'Not submitted'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-navy-500">
                <span className="font-semibold text-navy-800">Receipt file:</span>
                <span>
                  {payment.receipt_available
                    ? `${payment.receipt_file_name ?? 'receipt'}${payment.receipt_file_size ? ` · ${Math.round(payment.receipt_file_size / 1024)} KB` : ''}`
                    : 'No receipt attached'}
                </span>
              </div>
              <p className="rounded-xl border border-navy-100 bg-navy-50/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-navy-500">
                Receipts are stored in a private bucket and can only be opened through a short-lived signed link
                issued to an authorised user. Opening this link is recorded in the audit log by the API.
              </p>
            </div>
          </div>

          {(payment.events?.length ?? 0) > 0 && (
            <div className="surface overflow-hidden">
              <div className="border-b border-navy-100 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <Clock3 className="h-4 w-4 text-brand-500" /> Payment history
                </h2>
              </div>
              <div className="space-y-0 px-5 py-4">
                {payment.events!.map((entry, index) => (
                  <div key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < payment.events!.length - 1 && (
                      <span className="absolute left-[7px] top-4 h-full w-px bg-navy-100" />
                    )}
                    <span className="relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-brand-400 bg-surface" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <p className="text-[12px] font-semibold text-navy-900">
                          {titleCase(entry.event.replace(/\./g, ' '))}
                        </p>
                        <p className="text-[10px] text-navy-300">{formatDateTime(entry.created_at)}</p>
                      </div>
                      {entry.note && <p className="mt-0.5 text-[11px] leading-relaxed text-navy-500">{entry.note}</p>}
                      <p className="mt-0.5 text-[10px] text-navy-300">
                        {entry.actor_role === 'admin'
                          ? `Administrator${entry.actor_name ? ` · ${entry.actor_name}` : ''}`
                          : entry.actor_role === 'patient'
                            ? 'Patient'
                            : entry.actor_role === 'provider'
                              ? 'Easypaisa provider'
                              : 'System'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-500" /> Actions
            </h2>
            <div className="mt-3 space-y-2">
              {canVerify && (
                <Button
                  className="w-full"
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={() => setAction('verify')}
                >
                  Verify payment
                </Button>
              )}
              {canReject && (
                <Button
                  variant="outline"
                  className="w-full"
                  leftIcon={<XCircle className="h-4 w-4" />}
                  onClick={() => setAction('reject')}
                >
                  Reject with reason
                </Button>
              )}
              {canRefund && (
                <Button
                  variant="outline"
                  className="w-full"
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                  onClick={() => setAction('refund')}
                >
                  Request refund
                </Button>
              )}
              {canCompleteRefund && (
                <Button
                  variant="secondary"
                  className="w-full"
                  leftIcon={<Banknote className="h-4 w-4" />}
                  onClick={() => setAction('refund-complete')}
                >
                  Record refund completion
                </Button>
              )}
              {canCheckGateway && (
                <Button
                  variant="subtle"
                  className="w-full"
                  loading={gatewayMutation.isPending}
                  loadingText="Checking status…"
                  disabled={!gatewayConfigured}
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                  onClick={() => gatewayMutation.mutate()}
                >
                  Re-check gateway status
                </Button>
              )}
              {!canVerify && !canReject && !canRefund && !canCompleteRefund && !canCheckGateway && (
                <p className="text-[11.5px] leading-relaxed text-navy-500">
                  No actions are available for this status. The full history remains available for audit.
                </p>
              )}
            </div>
            {canCheckGateway && !gatewayConfigured && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
                Gateway credentials are not configured, so status checks cannot run. Manual payments remain fully
                supported.
              </p>
            )}
            {canVerify && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
                Only approve after matching the transaction ID and amount against the Easypaisa statement.
              </p>
            )}
            {payment.payment_mode === 'gateway' && (
              <p className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[10.5px] leading-relaxed text-indigo-800">
                Gateway payments are verified by signed provider callbacks. Manual approval is intentionally
                disabled for this record.
              </p>
            )}
          </div>

          <div className="surface p-5">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-navy-400">Quick links</h2>
            <div className="mt-3 space-y-2 text-[11.5px]">
              <Link
                to={`/admin/bookings/${payment.booking_id}`}
                className="flex items-center justify-between rounded-lg border border-navy-100 px-3 py-2 font-semibold text-navy-700 transition hover:border-brand-200 hover:bg-brand-50/40"
              >
                Open booking <ShieldAlert className="h-3.5 w-3.5 text-navy-300" />
              </Link>
              <Link
                to="/admin/audit"
                className="flex items-center justify-between rounded-lg border border-navy-100 px-3 py-2 font-semibold text-navy-700 transition hover:border-brand-200 hover:bg-brand-50/40"
              >
                Audit log <ShieldAlert className="h-3.5 w-3.5 text-navy-300" />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={action !== null}
        onClose={closeModal}
        title={
          action === 'verify'
            ? 'Verify this payment'
            : action === 'reject'
              ? 'Reject this payment'
              : action === 'refund'
                ? 'Request a refund'
                : 'Record a completed refund'
        }
        description={
          action === 'verify'
            ? 'Confirm the transaction ID and amount against the Easypaisa statement. The patient is notified immediately.'
            : action === 'reject'
              ? 'Explain why the evidence could not be verified. The patient can submit corrected details.'
              : action === 'refund'
                ? 'This moves the payment to refund pending. It does not claim money was returned yet.'
                : 'Only record a refund after the confirmation reference is available from Easypaisa.'
        }
      >
        <div className="space-y-4">
          {action === 'verify' && (
            <Textarea
              label="Internal note (optional)"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Matched against 12 Dec Easypaisa statement."
              maxLength={500}
            />
          )}
          {(action === 'reject' || action === 'refund') && (
            <Textarea
              label={action === 'reject' ? 'Rejection reason' : 'Refund reason'}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={
                action === 'reject'
                  ? 'e.g. Transaction ID does not match any received transfer.'
                  : 'e.g. Booking cancelled after payment; refund approved by laboratory.'
              }
              required
              maxLength={500}
            />
          )}
          {action === 'refund-complete' && (
            <>
              <Input
                label="Easypaisa refund confirmation reference"
                value={confirmationReference}
                onChange={(event) => setConfirmationReference(event.target.value)}
                placeholder="e.g. EP-REFUND-55221"
                required
              />
              <Textarea
                label="Internal note (optional)"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
              />
            </>
          )}
          {formError && <p className="text-[11px] font-medium text-rose-600">{formError}</p>}
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={closeModal} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={action === 'reject' ? 'danger' : action === 'refund-complete' ? 'secondary' : 'primary'}
            loading={busy}
            loadingText={
              action === 'verify'
                ? 'Confirming verification…'
                : action === 'reject'
                  ? 'Rejecting payment…'
                  : action === 'refund'
                    ? 'Updating refund…'
                    : 'Recording refund…'
            }
            onClick={submitAction}
          >
            {action === 'verify'
              ? 'Confirm verification'
              : action === 'reject'
                ? 'Reject payment'
                : action === 'refund'
                  ? 'Mark refund pending'
                  : 'Record refund'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
  strong,
  danger,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
      <dt className="text-navy-400">{label}</dt>
      <dd
        className={cn(
          'text-right font-semibold text-navy-900',
          mono && 'font-mono text-[11.5px]',
          strong && 'text-[14px] font-extrabold',
          danger && 'text-rose-700',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function InfoLine({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-navy-400">{label}</p>
        <p className="mt-0.5 break-words font-semibold text-navy-900">{value}</p>
      </div>
    </div>
  );
}
