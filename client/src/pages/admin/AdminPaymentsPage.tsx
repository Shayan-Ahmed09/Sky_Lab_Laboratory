import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Select } from '@/components/ui/Field';
import { PaymentStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatCurrency, formatDate, formatDateTime } from '@/lib/utils';

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'pending_verification', label: 'Awaiting verification' },
  { value: 'paid', label: 'Paid' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'failed,rejected', label: 'Failed / rejected' },
  { value: 'refund_pending', label: 'Refund pending' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'initiated', label: 'Initiated' },
];

export default function AdminPaymentsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [mode, setMode] = useState<'' | 'manual' | 'gateway'>('');
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search, 300);
  const pageSize = 15;

  const paymentsQuery = useQuery({
    queryKey: ['admin', 'payments', { search: debounced, status, mode, page }],
    queryFn: () =>
      api.admin.payments.list({
        search: debounced || undefined,
        status: status || undefined,
        mode: mode || undefined,
        page,
        pageSize,
      }),
    refetchInterval: 30000,
  });

  const metrics = paymentsQuery.data?.metrics;
  const payments = paymentsQuery.data?.items ?? [];
  const totalPages = paymentsQuery.data ? Math.max(1, Math.ceil(paymentsQuery.data.total / pageSize)) : 1;

  const stats = [
    {
      label: 'Awaiting verification',
      value: metrics?.awaiting_verification ?? 0,
      display: String(metrics?.awaiting_verification ?? 0),
      icon: Clock3,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Verified collection',
      value: metrics?.total_collected ?? 0,
      display: formatCurrency(metrics?.total_collected ?? 0),
      icon: BadgeCheck,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Refunds pending',
      value: metrics?.refunds_pending ?? 0,
      display: String(metrics?.refunds_pending ?? 0),
      icon: RefreshCw,
      tone: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Failed / rejected',
      value: metrics?.failed_payments ?? 0,
      display: String(metrics?.failed_payments ?? 0),
      icon: AlertTriangle,
      tone: 'bg-rose-50 text-rose-600',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Finance</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Payment verification</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Review Easypaisa transfers, audit decisions and track refunds. Amounts are read directly from the
            payment ledger.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-surface px-3 py-1.5 text-[10.5px] font-semibold text-navy-500">
          <Wallet className="h-3 w-3 text-brand-500" /> {metrics?.total_records ?? 0} payment records
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="surface flex items-center gap-3 p-4">
            <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', stat.tone)}>
              <stat.icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[10.5px] font-semibold uppercase tracking-wider text-navy-400">
                {stat.label}
              </p>
              <p className="truncate text-[19px] font-extrabold tracking-[-0.02em] text-navy-950">{stat.display}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search payment, booking, transaction, patient"
              className="input h-9 pl-9 text-[12px]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              containerClassName="w-full sm:w-48"
              className="h-9 text-[12px]"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select
              value={mode}
              onChange={(event) => {
                setMode(event.target.value as '' | 'manual' | 'gateway');
                setPage(1);
              }}
              containerClassName="w-full sm:w-36"
              className="h-9 text-[12px]"
            >
              <option value="">All modes</option>
              <option value="manual">Manual</option>
              <option value="gateway">Gateway</option>
            </Select>
          </div>
        </div>

        {paymentsQuery.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : paymentsQuery.isError ? (
          <ErrorState onRetry={() => void paymentsQuery.refetch()} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title="No payments match these filters"
            description="Try a different status, mode or search term."
          />
        ) : (
          <div className="divide-y divide-navy-100">
            {payments.map((payment, index) => (
              <motion.div
                key={payment.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.015, 0.12) }}
              >
                <Link
                  to={`/admin/payments/${payment.id}`}
                  className="group flex flex-wrap items-center gap-3 px-4 py-3.5 transition hover:bg-brand-50/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-500 group-hover:bg-brand-50 group-hover:text-brand-600">
                    <Wallet className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-navy-500">
                        {payment.payment_reference}
                      </span>
                      <PaymentStatusBadge status={payment.status} />
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider',
                          payment.payment_mode === 'gateway'
                            ? 'bg-indigo-50 text-indigo-600'
                            : 'bg-navy-100 text-navy-500',
                        )}
                      >
                        {payment.payment_mode}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] font-semibold text-navy-900">
                      {payment.patient_name ?? 'Patient'} · {formatCurrency(payment.amount)}
                    </p>
                    <p className="text-[10.5px] text-navy-400">
                      {payment.booking_reference ?? '—'}
                      {payment.collection_date ? ` · collection ${formatDate(payment.collection_date)}` : ''} ·
                      created {formatDateTime(payment.created_at)}
                      {payment.submitted_transaction_reference
                        ? ` · tx ${payment.submitted_transaction_reference}`
                        : ''}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-brand-600" />
                </Link>
              </motion.div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">
              Page {page} of {totalPages}
            </p>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-200 text-navy-500 transition hover:bg-navy-50 disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-200 text-navy-500 transition hover:bg-navy-50 disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
