import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Phone,
  Search,
  Users,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { cn, formatDate, formatDateTime, initials } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

export default function AdminPatientsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const debounced = useDebouncedValue(search, 300);
  const pageSize = 15;

  const patientsQuery = useQuery({
    queryKey: ['admin', 'patients', { search: debounced, page }],
    queryFn: () => api.admin.patients.list({ search: debounced || undefined, page, pageSize }),
  });

  const data = patientsQuery.data;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  const activeCount = items.filter((patient) => patient.is_active).length;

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
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-[10.5px] font-semibold text-navy-500">
          <Users className="h-3 w-3 text-brand-500" /> {data?.total ?? 0} registered patient{data?.total === 1 ? '' : 's'}
        </span>
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:w-80">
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
          <p className="text-[10.5px] text-navy-400">
            {search ? `${activeCount} active on this page` : 'Sorted by newest account first'}
          </p>
        </div>

        {patientsQuery.isError ? (
          <div className="p-4">
            <ErrorState title="Patients could not be loaded" message={(patientsQuery.error as Error)?.message} onRetry={() => void patientsQuery.refetch()} />
          </div>
        ) : patientsQuery.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-12 w-full" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title={search ? 'No patients match this search' : 'No patients yet'}
            description={search ? 'Try a different name, email or phone number.' : 'Patients are provisioned automatically on first sign-in.'}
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
                  <th>Joined</th>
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
                    <td className="whitespace-nowrap text-[10px] text-navy-400">{formatDate(patient.created_at)}</td>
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
