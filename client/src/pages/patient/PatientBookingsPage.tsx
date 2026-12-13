import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FlaskConical,
  MapPin,
  Search,
  Truck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatDate, formatCurrency, formatWindow } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { Booking } from '@/types';

const tabs = [
  { key: '', label: 'All bookings' },
  { key: 'pending_review', label: 'Pending review' },
  { key: 'approved,collector_assigned,sample_collected,received_at_lab,processing,report_ready', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled,rejected', label: 'Closed' },
];

const cancellable = ['pending_review', 'approved'];

export default function PatientBookingsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [reason, setReason] = useState('');
  const toast = useToast();
  const queryClient = useQueryClient();

  const status = params.get('status') ?? '';
  const debouncedSearch = useDebouncedValue(search, 300);
  const pageSize = 8;

  const bookingsQuery = useQuery({
    queryKey: ['bookings', 'mine', { status, search: debouncedSearch, page }],
    queryFn: () =>
      api.bookings.mine({
        status: status || undefined,
        search: debouncedSearch || undefined,
        page,
        pageSize,
      }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason: cancelReason }: { id: string; reason?: string }) => api.bookings.cancel(id, cancelReason),
    onSuccess: () => {
      toast.success('Booking cancelled', 'The laboratory has been notified.');
      setCancelTarget(null);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['patient'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => toast.error('Could not cancel booking', error instanceof Error ? error.message : undefined),
  });

  const data = bookingsQuery.data;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">My bookings</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Home collection requests</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">Track the laboratory workflow and manage your collection visits.</p>
        </div>
        <Link to="/booking" className={navButtonClass('primary')}>
          <CalendarPlus className="h-4 w-4" /> New booking
        </Link>
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto pb-1 no-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (tab.key) next.set('status', tab.key);
                  else next.delete('status');
                  setParams(next, { replace: true });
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
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-300" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search reference or test…"
              className="input h-9 pl-9 text-[12px]"
              aria-label="Search bookings"
            />
          </div>
        </div>

        {bookingsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              title="Bookings could not be loaded"
              message={(bookingsQuery.error as Error)?.message}
              onRetry={() => void bookingsQuery.refetch()}
            />
          </div>
        ) : bookingsQuery.isLoading ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-32 w-full rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="h-6 w-6" />}
            title={status ? 'No bookings match this filter' : 'No bookings yet'}
            description={
              status
                ? 'Try a different status tab or clear your search.'
                : 'Book your first home sample collection and track it from request to published report.'
            }
            action={
              <Link to="/booking" className={navButtonClass('primary')}>
                <CalendarPlus className="h-4 w-4" /> Book a home collection
              </Link>
            }
          />
        ) : (
          <div className="space-y-3 p-4">
            {items.map((booking, index) => (
              <motion.div
                key={booking.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.03 }}
                className="rounded-xl border border-navy-100 bg-[#fbfcfe] p-4 transition hover:border-brand-200 hover:bg-white hover:shadow-soft"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold tracking-wide text-navy-400">{booking.reference}</span>
                      <BookingStatusBadge status={booking.status} />
                      {booking.payment && <PaymentStatusBadge status={booking.payment.status} />}
                    </div>
                    <p className="mt-2 text-[13.5px] font-semibold leading-snug text-navy-900">
                      {booking.tests.map((test) => test.test_name).join(', ') || 'Laboratory tests'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-navy-500">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="h-3 w-3 text-navy-300" /> {formatDate(booking.collection_date)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock3 className="h-3 w-3 text-navy-300" /> {formatWindow(booking.window_start, booking.window_end)}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-navy-300" /> {booking.city}
                      </span>
                      {booking.assigned_collector && (
                        <span className="flex items-center gap-1">
                          <Truck className="h-3 w-3 text-navy-300" /> {booking.assigned_collector}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="text-[13px] font-bold text-navy-900">
                      {formatCurrency(
                        booking.total ??
                          booking.tests.reduce((sum, test) => sum + (test.price ?? 0), 0) +
                            (booking.home_collection_fee ?? 0),
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {cancellable.includes(booking.status) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => {
                            setCancelTarget(booking);
                            setReason('');
                          }}
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        >
                          Cancel
                        </Button>
                      )}
                      <Link
                        to={`/dashboard/bookings/${booking.id}`}
                        className={navButtonClass('outline', 'h-8 rounded-lg px-3 text-[11px]')}
                      >
                        Details <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>
                {booking.rejection_reason && booking.status === 'rejected' && (
                  <p className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                    Declined: {booking.rejection_reason}
                  </p>
                )}
                {booking.cancellation_reason && booking.status === 'cancelled' && (
                  <p className="mt-2.5 rounded-lg bg-navy-100/70 px-3 py-2 text-[11px] text-navy-600">
                    Cancelled: {booking.cancellation_reason}
                  </p>
                )}
              </motion.div>
            ))}
          </div>
        )}

        {data && data.total > pageSize && (
          <div className="flex items-center justify-between border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">
              Page {page} of {totalPages} · {data.total} booking{data.total === 1 ? '' : 's'}
            </p>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} rightIcon={<ChevronRight className="h-3.5 w-3.5" />}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel this booking?"
        description={cancelTarget ? `${cancelTarget.reference} · ${formatDate(cancelTarget.collection_date)}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep booking</Button>
            <Button
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={() => cancelTarget && cancelMutation.mutate({ id: cancelTarget.id, reason: reason.trim() || undefined })}
            >
              Cancel booking
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[12px] leading-relaxed text-amber-900">
            <UserRound className="mt-0.5 h-4 w-4 shrink-0" />
            Online cancellation is only available before collection is scheduled. If the collector is already on the
            way, contact laboratory support instead.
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
