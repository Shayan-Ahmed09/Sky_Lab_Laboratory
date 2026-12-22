import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  FlaskConical,
  Layers,
  LockKeyhole,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { FlagBadge } from '@/components/domain/StatusBadge';
import { cn, formatDate, formatDateTime, formatFileSize } from '@/lib/utils';
import type { ReportResult } from '@/types';

export default function PatientReportDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const reportQuery = useQuery({
    queryKey: ['reports', 'detail', id],
    queryFn: () => api.reports.get(id),
    enabled: Boolean(id),
  });

  const downloadMutation = useMutation({
    mutationFn: () => api.reports.download(id),
    onSuccess: (data) => {
      window.location.assign(data.url);
    },
    onError: (error) => {
      toast.error('Download failed', error instanceof Error ? error.message : 'The signed link could not be created.');
    },
  });

  const report = reportQuery.data?.report;

  const grouped = useMemo(() => {
    const map = new Map<string, ReportResult[]>();
    for (const result of report?.results ?? []) {
      const key = result.test_name ?? 'Laboratory results';
      map.set(key, [...(map.get(key) ?? []), result]);
    }
    return [...map.entries()];
  }, [report]);

  if (reportQuery.isLoading) return <PageLoader label="Opening your report…" />;

  if (reportQuery.isError || !report) {
    return (
      <ErrorState
        title="Report not available"
        message="This report does not exist, is not published, or is not associated with your account."
        onRetry={() => void reportQuery.refetch()}
      />
    );
  }

  const abnormal = (report.results ?? []).filter((result) => result.flag === 'high' || result.flag === 'low');

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => navigate('/dashboard/reports')}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to my reports
      </button>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="surface overflow-hidden">
        <div className="relative border-b border-navy-100 bg-gradient-to-br from-ink-950 to-ink-800 px-5 py-6 sm:px-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_120%_at_90%_0%,rgba(32,177,173,0.25),transparent_60%)]" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="h-2.5 w-2.5" /> Published report
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/40">Version {report.version}</span>
              </div>
              <h1 className="mt-3 max-w-2xl text-xl font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-2xl">
                {report.test_names?.join(' · ') || report.file_name}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/45">
                <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatDate(report.published_at)}</span>
                <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" /> {report.booking_reference}</span>
                <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" /> {report.results.length} structured value{report.results.length === 1 ? '' : 's'}</span>
              </p>
            </div>
            <Button
              variant="secondary"
              loading={downloadMutation.isPending}
              loadingText="Preparing download…"
              onClick={() => downloadMutation.mutate()}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Download official report
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 text-[10.5px] text-navy-400 sm:px-6">
          <span className="inline-flex items-center gap-1"><LockKeyhole className="h-3 w-3 text-brand-500" /> Served through a short-lived signed link</span>
          <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3 text-brand-500" /> Only visible to you</span>
          <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3 text-brand-500" /> {formatFileSize(report.file_size)} · {report.file_type.replace('application/', '').replace('image/', '').toUpperCase()}</span>
        </div>
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <div className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 px-5 py-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FlaskConical className="h-4 w-4 text-brand-500" /> Structured results
              </h2>
              {abnormal.length > 0 && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
                  {abnormal.length} outside reference range
                </span>
              )}
            </div>

            {report.results.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-[12.5px] font-medium text-navy-500">No structured values were entered for this report.</p>
                <p className="mt-1 text-[11px] text-navy-400">Download the official report file to review the laboratory document.</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={() => downloadMutation.mutate()} leftIcon={<Download className="h-3.5 w-3.5" />}>
                  Download report
                </Button>
              </div>
            ) : (
              <div className="space-y-5 p-5">
                {grouped.map(([testName, results]) => (
                  <div key={testName}>
                    <div className="mb-2 flex items-center gap-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">{testName}</h3>
                      <span className="h-px flex-1 bg-navy-100" />
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-navy-100">
                      <table className="table-base min-w-[620px]">
                        <thead>
                          <tr>
                            <th>Parameter</th>
                            <th>Result</th>
                            <th>Reference range</th>
                            <th>Flag</th>
                          </tr>
                        </thead>
                        <tbody>
                          {results.map((result) => (
                            <tr key={result.id}>
                              <td className="font-semibold text-navy-900">
                                {result.parameter_name}
                                {result.comment && <p className="mt-0.5 text-[10px] font-normal leading-relaxed text-navy-400">{result.comment}</p>}
                              </td>
                              <td className={cn('font-semibold', result.flag === 'high' && 'text-amber-700', result.flag === 'low' && 'text-sky-700')}>
                                {result.value_numeric ?? result.value_text ?? '—'}
                                {result.unit && <span className="ml-1 text-[10.5px] font-normal text-navy-400">{result.unit}</span>}
                              </td>
                              <td className="text-[11.5px] text-navy-400">
                                {result.reference_text ??
                                  (result.reference_min !== null || result.reference_max !== null
                                    ? `${result.reference_min ?? '—'} – ${result.reference_max ?? '—'}`
                                    : '—')}
                              </td>
                              <td><FlagBadge flag={result.flag} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-surface/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
            <BookOpenCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
            Reference ranges are supplied by the laboratory for this report. Ranges can vary with age, sex, method and
            clinical context. Do not change medication or treatment based on this page.
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
          <div className="surface p-5">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">Report details</h2>
            <dl className="mt-3 space-y-2.5 text-[11.5px]">
              <Row label="Report" value={report.file_name} />
              <Row label="Booking" value={report.booking_reference} />
              <Row label="Version" value={String(report.version)} />
              <Row label="Published" value={formatDateTime(report.published_at)} />
              <Row label="Collection" value={formatDate(report.collection_date)} />
              <Row label="File" value={`${report.file_type.replace('application/', '').replace('image/', '').toUpperCase()} · ${formatFileSize(report.file_size)}`} />
            </dl>
            <Button
              variant="primary"
              className="mt-4 w-full"
              loading={downloadMutation.isPending}
              loadingText="Preparing download…"
              onClick={() => downloadMutation.mutate()}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Download report
            </Button>
            <Link to={`/dashboard/bookings/${report.booking_id}`} className="mt-2 flex h-9 w-full items-center justify-center gap-1 rounded-lg border border-navy-200 bg-surface text-[11.5px] font-semibold text-navy-700 transition hover:bg-navy-50">
              View booking <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl border border-navy-100 bg-surface p-4">
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-900">
              <Stethoscope className="h-3.5 w-3.5 text-brand-500" /> Discuss with your doctor
            </p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-navy-400">
              Bring this report to your next appointment. Individual values should always be interpreted together with
              your symptoms, history and examination.
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5" /> Not medical advice
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-amber-800/75">
              This report is for informational purposes only and is not a diagnosis or treatment recommendation.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-navy-300">{label}</dt>
      <dd className="text-right font-medium text-navy-700">{value}</dd>
    </div>
  );
}
