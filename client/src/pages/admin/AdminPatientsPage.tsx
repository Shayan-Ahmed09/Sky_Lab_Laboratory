import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Filter,
  Phone,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/ui/Feedback';
import { saveBlob } from '@/lib/download';
import { cn, formatDate, formatDateTime, initials } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

export default function AdminPatientsPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [status, setStatus] = useState<'' | 'active' | 'inactive'>('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const navigate = useNavigate();
  const debounced = useDebouncedValue(search, 300);
  const pageSize = 15;

  const patientsQuery = useQuery({
    queryKey: ['admin', 'patients', { search: debounced, city, status, page }],
    queryFn: () =>
      api.admin.patients.list({
        search: debounced || undefined,
        city: city || undefined,
        status: status || undefined,
        page,
        pageSize,
      }),
  });

  const data = patientsQuery.data;
  const items = data?.items ?? [];
  const cities = data?.cities ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  const hasFilters = Boolean(search || city || status);

  const clearFilters = () => {
    setSearch('');
    setCity('');
    setStatus('');
    setPage(1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await api.admin.exports.patients({
        search: debounced || undefined,
        city: city || undefined,
        status: status || undefined,
      });
      saveBlob(blob, fileName);
      toast.success('Patients exported', 'The CSV download has started.');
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
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Patients</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Patient directory</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Find patients, review their booking and report history, and open related records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            loading={exporting}
            loadingText="Exporting CSV…"
            onClick={() => void exportCsv()}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export CSV
          </Button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-surface px-3 py-1.5 text-[10.5px] font-semibold text-navy-500">
            <Users className="h-3 w-3 text-brand-500" /> {data?.total ?? 0} registered patient{data?.total === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center">
          <div className="relative lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-300" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, email or phone…"
              className="input h-9 pl-9 text-[12px]"
              aria-label="Search patients"
            />
          </div>
          <select
            value={city}
            onChange={(event) => {
              setCity(event.target.value);
              setPage(1);
            }}
            className="input h-9 text-[12px] lg:w-44"
            aria-label="Filter by city"
          >
            <option value="">All cities</option>
            {cities.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | 'active' | 'inactive');
              setPage(1);
            }}
            className="input h-9 text-[12px] lg:w-40"
            aria-label="Filter by account status"
          >
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasFilters}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-navy-200 bg-surface px-3 text-[11.5px] font-semibold text-navy-600 transition hover:bg-navy-50 disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
          <p className="ml-auto hidden text-[10.5px] text-navy-400 lg:block">
            {hasFilters ? (
              <span className="inline-flex items-center gap-1">
                <Filter className="h-3 w-3" /> Filters applied
              </span>
            ) : (
              'Sorted by newest account first'
            )}
          </p>
        </div>

        {patientsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              title="Patients could not be loaded"
              message={(patientsQuery.error as Error)?.message}
              onRetry={() => void patientsQuery.refetch()}
            />
          </div>
        ) : patientsQuery.isLoading ? (
          <SkeletonTable rows={8} columns={7} label="Loading patients…" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title={hasFilters ? 'No patients match these filters' : 'No patients yet'}
            description={
              hasFilters
                ? 'Try a different name, email, phone number, city or account status.'
                : 'Patients are provisioned automatically on first sign-in.'
            }
            action={
              hasFilters ? (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Contact</th>
                  <th>City</th>
                  <th>Bookings</th>
                  <th>Reports</th>
                  <th>Last booking</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((patient) => (
                  <tr key={patient.id} className="cursor-pointer" onClick={() => navigate(`/admin/patients/${patient.id}`)}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-indigo-500 text-[10px] font-bold text-white">
                          {initials(patient.full_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-semibold text-navy-900">{patient.full_name}</p>
                          <p className="truncate text-[9.5px] text-navy-400">{patient.email ?? '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-[11px] text-navy-500">
                      <span className="inline-flex items-center gap-1"><Phone className="h-2.5 w-2.5 text-navy-300" /> {patient.phone ?? '—'}</span>
                    </td>
                    <td className="text-[11px] text-navy-500">{patient.city ?? '—'}</td>
                    <td>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy-700">
                        <CalendarCheck2 className="h-3 w-3 text-navy-300" /> {patient.bookings_count}
                      </span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy-700">
                        <FileText className="h-3 w-3 text-navy-300" /> {patient.published_reports}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-[10px] text-navy-400">{patient.last_booking_at ? formatDateTime(patient.last_booking_at) : '—'}</td>
                    <td>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider',
                          patient.is_active
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : 'bg-navy-100 text-navy-500',
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', patient.is_active ? 'bg-emerald-500' : 'bg-navy-400')} />
                        {patient.is_active ? 'Active' : 'Inactive'}
                      </span>
                      <p className="mt-1 text-[9px] text-navy-300">Joined {formatDate(patient.created_at)}</p>
                    </td>
                    <td className="text-right">
                      <Link
                        to={`/admin/patients/${patient.id}`}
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
            <p className="text-[11px] text-navy-400">Page {page} of {totalPages} · {data.total} patient{data.total === 1 ? '' : 's'}</p>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} rightIcon={<ChevronRight className="h-3.5 w-3.5" />}>Next</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
