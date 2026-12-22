import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Banknote,
  CheckCircle2,
  ClipboardCopy,
  Clock3,
  ExternalLink,
  FileImage,
  Info,
  Landmark,
  LockKeyhole,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Field';
import { ErrorState, PageLoader, ProgressBar } from '@/components/ui/Feedback';
import { PaymentStatusBadge } from '@/components/domain/StatusBadge';
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatFileSize,
  titleCase,
} from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

function CopyValue({ value, label }: { value: string; label: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success('Copied', `${label} copied to your clipboard.`);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          toast.error('Could not copy', 'Select the value and copy it manually.');
        }
      }}
      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-navy-200 bg-surface px-3.5 py-3 text-left transition hover:border-brand-300 hover:bg-brand-50/40"
    >
      <span>
        <span className="block text-[10px] font-bold uppercase tracking-wider text-navy-400">{label}</span>
        <span className="mt-0.5 block font-mono text-[15px] font-bold tracking-wide text-navy-950">{value}</span>
      </span>
      <span className="flex items-center gap-1 text-[10.5px] font-semibold text-brand-700">
        {copied ? <CheckCircle2 className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />}
        {copied ? 'Copied' : 'Copy'}
      </span>
    </button>
  );
}

export default function PaymentPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [transactionReference, setTransactionReference] = useState('');
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const paymentQuery = useQuery({
    queryKey: ['payments', 'detail', id],
    queryFn: () => api.payments.get(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.payment.status === 'pending_verification' ? 15000 : false,
  });

  const configQuery = useQuery({
    queryKey: ['payments', 'config'],
    queryFn: () => api.payments.config(),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['payments'] });
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['patient'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const submitMutation = useMutation({
    mutationFn: (paymentId: string) => {
      setUploadProgress(0);
      return api.payments.submit(
        paymentId,
        {
          transactionReference: transactionReference.trim(),
          note: note.trim() || undefined,
          receipt,
        },
        setUploadProgress,
      );
    },
    onSuccess: () => {
      toast.success('Payment submitted for verification', 'The laboratory will review your transfer and update the status.');
      setTransactionReference('');
      setNote('');
      setReceipt(null);
      setUploadProgress(0);
      invalidate();
    },
    onError: (error) => {
      setUploadProgress(0);
      toast.error('Could not submit payment', error instanceof Error ? error.message : undefined);
    },
  });

  const retryMutation = useMutation({
    mutationFn: (paymentId: string) => api.payments.retry(paymentId),
    onSuccess: () => {
      toast.success('You can submit the payment again');
      invalidate();
    },
    onError: (error) =>
      toast.error('Could not reopen this payment', error instanceof Error ? error.message : undefined),
  });

  const openReceipt = async () => {
    if (!id) return;
    try {
      const link = await api.payments.receipt(id);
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
        message="This payment does not exist or you do not have access to it."
        onRetry={() => void paymentQuery.refetch()}
      />
    );
  }

  const payment = paymentQuery.data.payment;
  const config = configQuery.data;
  const isPaid = payment.status === 'paid';
  const isPending = payment.status === 'pending_verification';
  const isClosedRefund = ['refund_pending', 'refunded'].includes(payment.status);
  const canSubmitManual = ['unpaid', 'initiated'].includes(payment.status) && payment.payment_mode === 'manual';
  const canRetry = ['failed', 'rejected'].includes(payment.status);
  const isGateway = payment.payment_mode === 'gateway';
  const maxMb = config?.maxReceiptMb ?? 5;

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (transactionReference.trim().length < 4) {
      setFormError('Enter the Easypaisa transaction ID shown in your payment confirmation.');
      return;
    }
    if (receipt) {
      if (receipt.size > maxMb * 1024 * 1024) {
        setFormError(`The receipt must be smaller than ${maxMb} MB.`);
        return;
      }
      if (!/\.(pdf|png|jpe?g)$/i.test(receipt.name)) {
        setFormError('Attach a PDF, PNG or JPEG receipt.');
        return;
      }
    }
    submitMutation.mutate(payment.id);
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => navigate(`/dashboard/bookings/${payment.booking_id}`)}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to booking
      </button>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Easypaisa payment</p>
          <h1 className="mt-1.5 flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">
            <span className="font-mono text-lg text-navy-500">{payment.payment_reference}</span>
            <PaymentStatusBadge status={payment.status} />
          </h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Booking <span className="font-semibold text-navy-700">{payment.booking_reference ?? '—'}</span> ·{' '}
            {formatCurrency(payment.amount)} {payment.currency}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-surface px-3 py-1.5 text-[10.5px] font-semibold text-navy-500">
          <LockKeyhole className="h-3 w-3 text-brand-500" /> Server-verified amount
        </span>
      </div>

      {isPaid && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5"
        >
          <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-[13px] font-semibold text-emerald-900">Payment verified</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-emerald-800/80">
              {payment.verified_at
                ? `Confirmed ${formatDateTime(payment.verified_at)}.`
                : 'The payment provider confirmed this transaction.'}{' '}
              Your booking continues through the laboratory workflow.
            </p>
          </div>
        </motion.div>
      )}

      {isPending && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="text-[13px] font-semibold text-amber-900">Awaiting laboratory verification</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-amber-800/80">
              Your evidence was received. A staff member must verify it manually — payment is never
              approved automatically by the browser. This page refreshes while it is under review.
            </p>
          </div>
        </div>
      )}

      {payment.status === 'rejected' && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="text-[13px] font-semibold text-rose-900">Payment could not be verified</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-rose-800/80">
              {payment.rejection_reason ?? 'The submitted evidence did not match the transfer.'} You can correct
              the details and submit again.
            </p>
          </div>
        </div>
      )}

      {payment.status === 'failed' && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="text-[13px] font-semibold text-rose-900">Payment did not complete</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-rose-800/80">
              {payment.failure_reason ?? 'You can restart this payment safely.'}
            </p>
          </div>
        </div>
      )}

      {isClosedRefund && (
        <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3.5">
          <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <div>
            <p className="text-[13px] font-semibold text-indigo-900">
              {payment.status === 'refunded' ? 'Refund recorded' : 'Refund pending'}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-indigo-800/80">
              {payment.refund_reason ?? 'The laboratory is processing the refund.'}{' '}
              {payment.status === 'refund_pending'
                ? 'A refund has been requested but not yet confirmed. SkyLab will not claim money was returned until it is recorded.'
                : `Refund confirmation: ${payment.refund_confirmed_reference ?? '—'}.`}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {canSubmitManual && (
            <div className="surface overflow-hidden">
              <div className="border-b border-navy-100 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <Smartphone className="h-4 w-4 text-brand-500" /> Send the exact amount via Easypaisa
                </h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-navy-500">
                  Transfer <span className="font-bold text-navy-900">{formatCurrency(payment.amount)}</span> to
                  the receiving number below, then submit the transaction ID. Include the booking reference
                  if your Easypaisa app allows a note.
                </p>
              </div>
              <div className="space-y-4 px-5 py-5">
                <CopyValue value={config?.receivingNumber ?? '03113496516'} label="Easypaisa receiving number" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-navy-200 bg-navy-50/50 px-3.5 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Account title</p>
                    <p className="mt-0.5 text-[12.5px] font-semibold text-navy-900">
                      {config?.accountTitle ?? 'SkyLab Diagnostics'}
                    </p>
                  </div>
                  <CopyValue value={payment.booking_reference ?? ''} label="Booking reference" />
                </div>

                <ol className="space-y-2 rounded-xl border border-navy-100 bg-surface px-4 py-3.5 text-[11.5px] leading-relaxed text-navy-600">
                  <li className="flex gap-2">
                    <span className="font-bold text-brand-700">1.</span> Open Easypaisa and send the exact amount
                    shown above.
                  </li>
                  <li className="flex gap-2">
                    <span className="font-bold text-brand-700">2.</span> Copy the transaction ID from your
                    confirmation SMS or app receipt.
                  </li>
                  <li className="flex gap-2">
                    <span className="font-bold text-brand-700">3.</span> Submit the ID below with an optional
                    screenshot. Staff will verify it before your booking is approved.
                  </li>
                </ol>

                <form className="space-y-4 border-t border-navy-100 pt-4" onSubmit={onSubmit}>
                  <Input
                    label="Easypaisa transaction ID"
                    placeholder="e.g. EP-123456789"
                    value={transactionReference}
                    onChange={(event) => setTransactionReference(event.target.value)}
                    required
                    hint="Letters, numbers, dots, dashes and slashes only."
                  />
                  <Textarea
                    label="Note for the laboratory (optional)"
                    placeholder="Anything that helps us match your transfer."
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={300}
                  />
                  <div>
                    <label className="label" htmlFor="receipt-file">
                      Receipt screenshot (optional)
                    </label>
                    <label
                      htmlFor="receipt-file"
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-3.5 transition',
                        receipt
                          ? 'border-brand-300 bg-brand-50/50'
                          : 'border-navy-200 bg-surface hover:border-brand-300 hover:bg-brand-50/30',
                      )}
                    >
                      {receipt ? (
                        <FileImage className="h-5 w-5 shrink-0 text-brand-600" />
                      ) : (
                        <UploadCloud className="h-5 w-5 shrink-0 text-navy-300" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-semibold text-navy-900">
                          {receipt ? receipt.name : 'Attach a PDF, PNG or JPEG'}
                        </span>
                        <span className="block text-[10.5px] text-navy-400">
                          {receipt ? formatFileSize(receipt.size) : `Up to ${maxMb} MB. Stored privately.`}
                        </span>
                      </span>
                      <input
                        id="receipt-file"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                        className="sr-only"
                        onChange={(event) => {
                          setReceipt(event.target.files?.[0] ?? null);
                          setFormError(null);
                        }}
                      />
                    </label>
                  </div>
                  {formError && (
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-rose-600">
                      <Info className="h-3.5 w-3.5" /> {formError}
                    </p>
                  )}
                  {submitMutation.isPending && receipt && (
                    <ProgressBar
                      value={uploadProgress}
                      label={uploadProgress < 100 ? 'Uploading receipt…' : 'Verifying submission…'}
                    />
                  )}
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    loading={submitMutation.isPending}
                    leftIcon={<ShieldCheck className="h-4 w-4" />}
                  >
                    {submitMutation.isPending && receipt && uploadProgress < 100
                      ? `Uploading ${uploadProgress}%`
                      : 'Submit payment for verification'}
                  </Button>
                  <p className="text-center text-[10.5px] leading-relaxed text-navy-400">
                    Submitting evidence does not mark the payment as paid. Only the laboratory can approve it.
                  </p>
                </form>
              </div>
            </div>
          )}

          {isGateway && ['unpaid', 'initiated', 'failed'].includes(payment.status) && (
            <div className="surface overflow-hidden">
              <div className="border-b border-navy-100 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <Landmark className="h-4 w-4 text-brand-500" /> Easypaisa gateway checkout
                </h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-navy-500">
                  This payment uses the merchant gateway. The provider confirms the result directly with
                  SkyLab; a browser success page alone never marks a payment as paid.
                </p>
              </div>
              <div className="px-5 py-5">
                {payment.gateway_checkout_url ? (
                  <a
                    href={payment.gateway_checkout_url}
                    className={navButtonClass('secondary', 'h-11 w-full rounded-xl px-5 text-sm')}
                  >
                    Continue to Easypaisa <ExternalLink className="h-4 w-4" />
                  </a>
                ) : (
                  <p className="text-[12px] text-navy-500">
                    The checkout link is not available yet. Please try again shortly or contact support.
                  </p>
                )}
              </div>
            </div>
          )}

          {canRetry && (
            <div className="surface px-5 py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[12.5px] font-semibold text-navy-900">Try this payment again</p>
                  <p className="mt-0.5 text-[11.5px] text-navy-500">
                    This keeps the same payment record and audit history.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  loading={retryMutation.isPending}
                  loadingText="Retrying payment…"
                  onClick={() => retryMutation.mutate(payment.id)}
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                >
                  Retry payment
                </Button>
              </div>
            </div>
          )}

          {(isPending || isPaid || isClosedRefund || payment.submitted_at) && (
            <div className="surface overflow-hidden">
              <div className="border-b border-navy-100 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <ReceiptText className="h-4 w-4 text-brand-500" /> Submitted evidence
                </h2>
              </div>
              <dl className="divide-y divide-navy-100 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <dt className="text-navy-400">Transaction reference</dt>
                  <dd className="font-mono font-semibold text-navy-900">
                    {payment.submitted_transaction_reference ?? '—'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <dt className="text-navy-400">Submitted</dt>
                  <dd className="font-semibold text-navy-900">{formatDateTime(payment.submitted_at)}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <dt className="text-navy-400">Receipt</dt>
                  <dd>
                    {payment.receipt_available ? (
                      <Button variant="ghost" size="sm" onClick={() => void openReceipt()} leftIcon={<FileImage className="h-3.5 w-3.5" />}>
                        {payment.receipt_file_name ?? 'View receipt'}
                      </Button>
                    ) : (
                      <span className="text-navy-400">Not attached</span>
                    )}
                  </dd>
                </div>
                {payment.status === 'rejected' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <dt className="text-navy-400">Rejection reason</dt>
                    <dd className="font-semibold text-rose-700">{payment.rejection_reason ?? '—'}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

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
                        <p className="text-[12px] font-semibold text-navy-900">{titleCase(entry.event.replace(/\./g, ' '))}</p>
                        <p className="text-[10px] text-navy-300">{formatDateTime(entry.created_at)}</p>
                      </div>
                      {entry.note && <p className="mt-0.5 text-[11px] leading-relaxed text-navy-500">{entry.note}</p>}
                      <p className="mt-0.5 text-[10px] text-navy-300">
                        {entry.actor_role === 'admin'
                          ? `Laboratory staff${entry.actor_name ? ` · ${entry.actor_name}` : ''}`
                          : entry.actor_role === 'patient'
                            ? 'You'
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
            <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-navy-400">Amount</h2>
            <p className="mt-2 text-[30px] font-extrabold tracking-[-0.04em] text-navy-950">
              {formatCurrency(payment.amount)}
            </p>
            <p className="text-[11px] text-navy-400">{payment.currency} · calculated by SkyLab</p>
            <div className="mt-4 space-y-2 border-t border-navy-100 pt-4 text-[11.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-navy-400">Method</span>
                <span className="font-semibold text-navy-900">Easypaisa</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-navy-400">Mode</span>
                <span className="font-semibold text-navy-900">{isGateway ? 'Gateway' : 'Manual transfer'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-navy-400">Created</span>
                <span className="font-semibold text-navy-900">{formatDateTime(payment.created_at)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-navy-400">Booking</span>
                <Link
                  to={`/dashboard/bookings/${payment.booking_id}`}
                  className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                >
                  {payment.booking_reference ?? 'View'} <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <Banknote className="h-3.5 w-3.5 text-brand-500" /> How verification works
            </h2>
            <ul className="mt-3 space-y-2.5 text-[11.5px] leading-relaxed text-navy-500">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                The amount is calculated on the server from your booking snapshot.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                Manual proof is stored privately and never auto-approved.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                Staff verify the transfer and audit every decision.
              </li>
            </ul>
          </div>

          <div className="surface p-5">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-navy-400">Need help?</h2>
            <p className="mt-2 text-[11.5px] leading-relaxed text-navy-500">
              Contact SkyLab support with payment reference{' '}
              <span className="font-mono font-semibold text-navy-800">{payment.payment_reference}</span>.
            </p>
            <Link
              to="/dashboard/notifications"
              className={navButtonClass('ghost', 'mt-3 h-9 w-full rounded-lg px-3 text-[11px]')}
            >
              View notifications
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
