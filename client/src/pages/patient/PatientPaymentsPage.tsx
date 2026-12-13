import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LockKeyhole,
  Search,
  Wallet,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PaymentStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatCurrency, formatDateTime } from '@/lib/utils';

const tabs = [
  { key: '', label: 'All' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'pending_verification', label: 'Awaiting verification' },
  { key: 'paid', label: 'Paid' },
  { key: 'rejected,failed', label: 'Needs attention' },
  { key: 'refund_pending,refunded', label: 'Refunds' },
];

export default function PatientPaymentsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search, 300);
  const pageSize = 10;

  const paymentsQuery = useQuery({
    queryKey: ['payments', 'mine', { search: debounced, status, page }],
    queryFn: () =>
      api.payments.mine({
        search: debounced || undefined,
        status: status || undefined,
        page,
        pageSize,
      }),
  });

  const payments = paymentsQuery.data?.items ?? [];
  const totalPages = paymentsQuery.data ? Math.max(1, Math.ceil(paymentsQuery.data.total / pageSize)) : 1;
  const paidTotal = payments
    .filter((payment) => payment.status === 'paid')
    .reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Payments</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Easypaisa payments</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Track transfer verification, receipts and refunds. Amounts are calculated on the server.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-[10.5px] font-semibold text-navy-500">
          <LockKeyhole className="h-3 w-3 text-brand-500" /> Private records
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Wallet className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-navy-400">Records</p>
            <p className="text-[18px] font-extrabold text-navy-950">{paymentsQuery.data?.total ?? 0}</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CreditCard className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-navy-400">Paid on this page</p>
            <p className="text-[18px] font-extrabold text-navy-950">{formatCurrency(paidTotal)}</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Search className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-navy-400">Awaiting review</p>
            <p className="text-[18px] font-extrabold text-navy-950">
              {payments.filter((payment) => payment.status === 'pending_verification').length}
            </p>
          </div>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatus(tab.key);
                  setPage(1);
                }}
                className={cn(
                  'shrink-0 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition',
                  status === tab.key ? 'bg-navy-900 text-white' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-900',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <label className="relative block w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search reference or transaction ID"
              className="input h-9 pl-9 text-[12px]"
            />
          </label>
        </div>

        {paymentsQuery.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : paymentsQuery.isError ? (
          <ErrorState onRetry={() => void paymentsQuery.refetch()} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title="No payments found"
            description="Create a booking to start an Easypaisa payment, or adjust the filters."
            action={
              <Link to="/booking" className="text-[12px] font-semibold text-brand-700 hover:underline">
                Book a home collection
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-navy-100">
            {payments.map((payment, index) => (
              <motion.div
                key={payment.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.02, 0.12) }}
              >
                <Link
                  to={`/dashboard/payments/${payment.id}`}
                  className="group flex flex-wrap items-center gap-3 px-4 py-3.5 transition hover:bg-brand-50/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-500 group-hover:bg-brand-50 group-hover:text-brand-600">
                    <Wallet className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-navy-400">{payment.payment_reference}</span>
                      <PaymentStatusBadge status={payment.status} />
                    </div>
                    <p className="mt-0.5 text-[12.5px] font-semibold text-navy-900">
                      {formatCurrency(payment.amount)} · booking {payment.booking_reference ?? '—'}
                    </p>
                    <p className="text-[10.5px] text-navy-400">
                      {payment.collection_date ? `${payment.window_label ?? ''} collection` : 'Home collection'} ·{' '}
                      created {formatDateTime(payment.created_at)}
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
