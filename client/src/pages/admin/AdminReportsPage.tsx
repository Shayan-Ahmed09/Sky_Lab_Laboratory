import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  FileWarning,
  Search,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/ui/Feedback';
import { saveBlob } from '@/lib/download';
import { ReportStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatDate, formatDateTime, titleCase } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

const tabs = [
  { key: '', label: 'All reports' },
  { key: 'uploaded', label: 'Uploaded' },
  { key: 'processing_review', label: 'Under review' },
  { key: 'published', label: 'Published' },
  { key: 'superseded', label: 'Superseded' },
];

export default function AdminReportsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const debounced = useDebouncedValue(search, 300);
  const status = params.get('status') ?? '';
  const pageSize = 15;

  const reportsQuery = useQuery({
    queryKey: ['admin', 'reports', { status, search: debounced, page }],
    queryFn: () =>
      api.admin.reports.list({
        status: status || undefined,
        search: debounced || undefined,
        page,
        pageSize,
      }),
  });

  const analyticsQuery = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => api.admin.analytics() });
  const reportStatus = analyticsQuery.data?.report_status ?? [];

  const data = reportsQuery.data;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  const countFor = (key: string) => {
    if (!key) return reportStatus.reduce((sum, entry) => sum + entry.count, 0);
    return reportStatus.find((entry) => entry.status === key)?.count ?? 0;
  };

  const setStatus = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('status', value);
    else next.delete('status');
    setParams(next, { replace: true });
    setPage(1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await api.admin.exports.reports({
        status: status || undefined,
        search: debounced || undefined,
      });
      saveBlob(blob, fileName);
      toast.success('Reports exported', 'The CSV download has started.');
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
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Reports</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Report pipeline</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Enter structured values manually and publish official laboratory reports securely.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={exporting} loadingText="Exporting CSV…" onClick={() => void exportCsv()} leftIcon={<Download className="h-4 w-4" />}>
            Export CSV
          </Button>
          <Link to="/admin/bookings" className={navButtonClass('outline')}>
            <FileWarning className="h-4 w-4" /> Awaiting upload
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Uploaded', value: countFor('uploaded'), icon: FileText, tone: 'bg-sky-50 text-sky-600' },
          { label: 'Under review', value: countFor('processing_review'), icon: Clock3, tone: 'bg-amber-50 text-amber-600' },
          { label: 'Published versions', value: countFor('published'), icon: FileCheck2, tone: 'bg-emerald-50 text-emerald-600' },
          { label: 'Superseded', value: countFor('superseded'), icon: FileWarning, tone: 'bg-navy-100 text-navy-500' },
        ].map((stat) => (
          <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-navy-100 bg-surface p-3.5">
            <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', stat.tone)}>
              <stat.icon className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-lg font-extrabold leading-none text-navy-950">{stat.value}</p>
              <p className="mt-1 text-[10.5px] font-medium text-navy-400">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1 overflow-x-auto pb-1 no-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatus(tab.key)}
                className={cn(
                  'shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition',
                  status === tab.key ? 'tab-active' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-900',
                )}
              >
                {tab.label}
                <span className={cn('ml-1.5 text-[9.5px]', status === tab.key ? 'text-white/60' : 'text-navy-300')}>{countFor(tab.key)}</span>
              </button>
            ))}
          </div>
          <div className="relative lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-300" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search patient, reference or file…"
              className="input h-9 pl-9 text-[12px]"
              aria-label="Search reports"
            />
          </div>
        </div>

        {reportsQuery.isError ? (
          <div className="p-4">
            <ErrorState title="Reports could not be loaded" message={(reportsQuery.error as Error)?.message} onRetry={() => void reportsQuery.refetch()} />
          </div>
        ) : reportsQuery.isLoading ? (
          <SkeletonTable rows={6} columns={7} label="Loading reports…" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={status || search ? 'No reports match these filters' : 'No reports uploaded yet'}
            description={status || search ? 'Try another status tab or clear the search.' : 'Upload a report from a booking to start the review and publication workflow.'}
            action={!status && !search ? <Link to="/admin/bookings" className={navButtonClass('primary')}>Go to bookings</Link> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Patient</th>
                  <th>Booking</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((report) => (
                  <tr key={report.id} className="cursor-pointer" onClick={() => navigate(`/admin/reports/${report.id}`)}>
                    <td>
                      <p className="max-w-[220px] truncate text-[12px] font-semibold text-navy-900">{report.file_name}</p>
                      <p className="mt-0.5 text-[9.5px] text-navy-400">{report.published_at ? `Published ${formatDate(report.published_at)}` : 'Not published'}</p>
                    </td>
                    <td>
                      <p className="text-[11.5px] font-medium text-navy-800">{report.patient_name ?? '—'}</p>
                      <p className="text-[9.5px] text-navy-400">{report.patient_email ?? '—'}</p>
                    </td>
                    <td>
                      <p className="font-mono text-[10px] font-semibold text-navy-500">{report.booking_reference}</p>
                      <p className="mt-0.5 text-[9.5px] text-navy-400">{titleCase(report.booking_status ?? '')}</p>
                    </td>
                    <td className="text-[11px] font-semibold text-navy-600">v{report.version}</td>
                    <td><ReportStatusBadge status={report.status} /></td>
                    <td className="whitespace-nowrap text-[10px] text-navy-400">{formatDateTime(report.created_at)}</td>
                    <td className="text-right">
                      <Link
                        to={`/admin/reports/${report.id}`}
                        onClick={(event) => event.stopPropagation()}
                        className={navButtonClass('outline', 'h-7 rounded-md px-2.5 text-[10px]')}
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
            <p className="text-[11px] text-navy-400">Page {page} of {totalPages} · {data.total} report{data.total === 1 ? '' : 's'}</p>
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
