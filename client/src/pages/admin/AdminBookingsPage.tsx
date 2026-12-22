import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Filter,
  Search,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/components/ui/Toast';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { saveBlob } from '@/lib/download';
import { BookingStatusBadge } from '@/components/domain/StatusBadge';
import { BOOKING_STATUS_META, cn, formatDate, formatDateTime } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { BookingStatus } from '@/types';

const statuses = Object.keys(BOOKING_STATUS_META) as BookingStatus[];

export default function AdminBookingsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const debounced = useDebouncedValue(search, 300);
  const status = params.get('status') ?? '';
  const pageSize = 15;

  const bookingsQuery = useQuery({
    queryKey: ['admin', 'bookings', { search: debounced, status, dateFrom, dateTo, page }],
    queryFn: () =>
      api.admin.bookings.list({
        search: debounced || undefined,
        status: status || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        pageSize,
      }),
  });

  const data = bookingsQuery.data;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  const filtersCount = [status, debounced, dateFrom, dateTo].filter(Boolean).length;

  const setStatus = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('status', value);
    else next.delete('status');
    setParams(next, { replace: true });
    setPage(1);
  };

  const clear = () => {
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setParams({}, { replace: true });
    setPage(1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await api.admin.exports.bookings({
        search: debounced || undefined,
        status: status || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      saveBlob(blob, fileName);
      toast.success('Bookings exported', 'The CSV download has started.');
    } catch (error) {
      toast.error('Export failed', error instanceof Error ? error.message : undefined);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Bookings</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Collection requests</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">Review, approve, schedule and progress every home collection.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={exporting} loadingText="Exporting CSV…" onClick={() => void exportCsv()} leftIcon={<Download className="h-4 w-4" />}>
            Export CSV
          </Button>
          <Link to="/admin/bookings?status=pending_review" className={navButtonClass('outline')}>
            <ClipboardList className="h-4 w-4" /> Review queue
          </Link>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="border-b border-navy-100 p-4">
          <div className="grid gap-3 lg:grid-cols-[1fr_180px_150px_150px_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-300" />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search reference, patient name or phone…"
                className="input h-9 pl-9 text-[12px]"
                aria-label="Search bookings"
              />
            </div>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="input h-9 text-[12px]"
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {statuses.map((value) => (
                <option key={value} value={value}>{BOOKING_STATUS_META[value].label}</option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setPage(1);
              }}
              className="input h-9 text-[11.5px]"
              aria-label="Collection date from"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setDateTo(event.target.value);
                setPage(1);
              }}
              className="input h-9 text-[11.5px]"
              aria-label="Collection date to"
            />
            <button
              type="button"
              onClick={clear}
              disabled={filtersCount === 0}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-navy-200 bg-surface px-3 text-[11.5px] font-semibold text-navy-600 transition hover:bg-navy-50 disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
          {filtersCount > 0 && (
            <p className="mt-2 flex items-center gap-1 text-[10.5px] font-medium text-navy-400">
              <Filter className="h-3 w-3" /> {filtersCount} filter{filtersCount === 1 ? '' : 's'} applied
            </p>
          )}
        </div>

        {bookingsQuery.isError ? (
          <div className="p-4">
            <ErrorState title="Bookings could not be loaded" message={(bookingsQuery.error as Error)?.message} onRetry={() => void bookingsQuery.refetch()} />
          </div>
        ) : bookingsQuery.isLoading ? (
          <SkeletonTable rows={6} columns={7} label="Loading bookings…" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No bookings match these filters"
            description={filtersCount > 0 ? 'Try relaxing the filters or clearing the search.' : 'New booking requests will appear here.'}
            action={filtersCount > 0 ? <Button variant="outline" size="sm" onClick={clear}>Clear filters</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Patient</th>
                  <th>Tests</th>
                  <th>Collection</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((booking) => (
                  <tr key={booking.id} className="cursor-pointer" onClick={() => navigate(`/admin/bookings/${booking.id}`)}>
                    <td>
                      <p className="font-mono text-[10.5px] font-bold tracking-wide text-navy-700">{booking.reference}</p>
                      <p className="mt-0.5 text-[10px] text-navy-400">{booking.city}</p>
                    </td>
                    <td>
                      <p className="text-[12px] font-semibold text-navy-900">{booking.patient_name}</p>
                      <p className="text-[10px] text-navy-400">{booking.patient_email ?? booking.contact_phone}</p>
                    </td>
                    <td className="max-w-[220px]">
                      <p className="truncate text-[11px] text-navy-600">{booking.tests.map((test) => test.test_name).join(', ')}</p>
                      <p className="text-[9.5px] text-navy-300">{booking.tests.length} test{booking.tests.length === 1 ? '' : 's'}</p>
                    </td>
                    <td>
                      <p className="text-[11px] font-medium text-navy-700">{formatDate(booking.collection_date)}</p>
                      <p className="text-[9.5px] text-navy-400">{booking.window_label}</p>
                    </td>
                    <td><BookingStatusBadge status={booking.status} /></td>
                    <td className="whitespace-nowrap text-[10px] text-navy-400">{formatDateTime(booking.created_at)}</td>
                    <td className="text-right">
                      <Link
                        to={`/admin/bookings/${booking.id}`}
                        onClick={(event) => event.stopPropagation()}
                        className={cn(navButtonClass('outline', 'h-7 rounded-md px-2.5 text-[10px]'))}
                      >
                        Open <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > pageSize && (
          <div className="flex items-center justify-between border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">Page {page} of {totalPages} · {data.total} booking{data.total === 1 ? '' : 's'}</p>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} rightIcon={<ChevronRight className="h-3.5 w-3.5" />}>Next</Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-[10.5px] text-navy-400">
        <CalendarDays className="h-3.5 w-3.5" />
        Collection dates are shown in the laboratory timezone (Asia/Karachi).
      </div>
    </div>
  );
}
