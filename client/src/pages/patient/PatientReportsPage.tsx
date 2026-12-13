import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  LockKeyhole,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { cn, formatDate } from '@/lib/utils';

export default function PatientReportsPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search, 300);
  const pageSize = 9;

  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: () => api.tests.categories() });
  const reportsQuery = useQuery({
    queryKey: ['reports', 'mine', { search: debounced, category, page }],
    queryFn: () =>
      api.reports.mine({
        search: debounced || undefined,
        category: category || undefined,
        page,
        pageSize,
      }),
  });

  const reports = reportsQuery.data?.items ?? [];
  const totalPages = reportsQuery.data ? Math.max(1, Math.ceil(reportsQuery.data.total / pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">My reports</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Published laboratory reports</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Only reports published by the laboratory appear here. Older versions are retained privately for audit.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-[10.5px] font-semibold text-navy-500">
          <LockKeyhole className="h-3 w-3 text-brand-500" /> Private · signed access
        </span>
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setCategory('');
                setPage(1);
              }}
              className={cn(
                'shrink-0 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition',
                !category ? 'bg-navy-900 text-white' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-900',
              )}
            >
              All reports
            </button>
            {(categoriesQuery.data?.categories ?? []).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCategory(item.id);
                  setPage(1);
                }}
                className={cn(
                  'shrink-0 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition',
                  category === item.id ? 'bg-navy-900 text-white' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-900',
                )}
              >
                {item.name}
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
              placeholder="Search reports…"
              className="input h-9 pl-9 text-[12px]"
              aria-label="Search reports"
            />
          </div>
        </div>

        {reportsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              title="Reports could not be loaded"
              message={(reportsQuery.error as Error)?.message}
              onRetry={() => void reportsQuery.refetch()}
            />
          </div>
        ) : reportsQuery.isLoading ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <Skeleton key={key} className="h-44 w-full rounded-xl" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={search || category ? 'No reports match these filters' : 'No published reports yet'}
            description={
              search || category
                ? 'Try a different category or search term.'
                : 'Your reports will appear here after the laboratory reviews the results and publishes the report.'
            }
            action={
              <Link to="/dashboard/bookings" className="inline-flex items-center gap-1.5 rounded-xl border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-800 shadow-sm transition hover:bg-navy-50">
                <FlaskConical className="h-4 w-4" /> View my bookings
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {reports.map((report, index) => (
              <motion.div
                key={report.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.03 }}
              >
                <Link
                  to={`/dashboard/reports/${report.id}`}
                  className="group flex h-full flex-col rounded-xl border border-navy-100 bg-[#fbfcfe] p-4 transition hover:border-brand-200 hover:bg-white hover:shadow-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand-600 ring-1 ring-navy-100">
                      <FileText className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                      Published
                    </span>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[13px] font-semibold leading-snug text-navy-900 group-hover:text-brand-700">
                    {report.test_names?.join(', ') || report.file_name}
                  </p>
                  <p className="mt-1 text-[10.5px] text-navy-400">
                    {report.booking_reference} · v{report.version}
                  </p>
                  <div className="mt-auto flex items-center justify-between border-t border-navy-100 pt-3">
                    <div>
                      <p className="text-[10px] font-medium text-navy-400">Published {formatDate(report.published_at)}</p>
                      <p className="mt-0.5 text-[9.5px] text-navy-300">
                        {report.result_count ?? 0} structured value{(report.result_count ?? 0) === 1 ? '' : 's'}
                      </p>
                    </div>
                    {report.has_ai_explanation && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-brand-700">
                        <BrainCircuit className="h-2.5 w-2.5" /> AI
                      </span>
                    )}
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}

        {reportsQuery.data && reportsQuery.data.total > pageSize && (
          <div className="flex items-center justify-between border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">
              Page {page} of {totalPages} · {reportsQuery.data.total} report{reportsQuery.data.total === 1 ? '' : 's'}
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

      <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-white/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
        <SlidersHorizontal className="mt-0.5 h-3 w-3 shrink-0 text-navy-300" />
        <span>
          Only <strong className="font-semibold text-navy-600">published</strong> report versions are shown. If a report is
          corrected, the previous version is superseded and retained for audit rather than silently overwritten.
        </span>
      </div>
    </div>
  );
}
