import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  FlaskConical,
  ListPlus,
  LockKeyhole,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { ReportStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatDate, formatDateTime, formatFileSize } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { ReportResult } from '@/types';

type EditableResult = {
  key: string;
  parameterName: string;
  testName: string;
  valueNumeric: string;
  valueText: string;
  unit: string;
  referenceMin: string;
  referenceMax: string;
  referenceText: string;
  comment: string;
};

function fromResult(result: ReportResult): EditableResult {
  return {
    key: result.id,
    parameterName: result.parameter_name,
    testName: result.test_name ?? '',
    valueNumeric: result.value_numeric === null ? '' : String(result.value_numeric),
    valueText: result.value_text ?? '',
    unit: result.unit ?? '',
    referenceMin: result.reference_min === null ? '' : String(result.reference_min),
    referenceMax: result.reference_max === null ? '' : String(result.reference_max),
    referenceText: result.reference_text ?? '',
    comment: result.comment ?? '',
  };
}

const emptyResult = (): EditableResult => ({
  key: crypto.randomUUID(),
  parameterName: '',
  testName: '',
  valueNumeric: '',
  valueText: '',
  unit: '',
  referenceMin: '',
  referenceMax: '',
  referenceText: '',
  comment: '',
});

export default function AdminReportDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const reportQuery = useQuery({
    queryKey: ['admin', 'report', id],
    queryFn: () => api.admin.reports.get(id),
    enabled: Boolean(id),
  });

  const [rows, setRows] = useState<EditableResult[]>([]);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);

  const report = reportQuery.data?.report;
  const locked = Boolean(report && ['published', 'superseded'].includes(report.status));

  useEffect(() => {
    if (!report) return;
    setRows(report.results.map(fromResult));
  }, [report?.id, report?.updated_at]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'report', id] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['reports'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const saveResults = useMutation({
    mutationFn: async () => {
      const payload = rows
        .filter((row) => row.parameterName.trim() || row.valueNumeric || row.valueText)
        .map((row) => ({
          parameterName: row.parameterName.trim(),
          testName: row.testName.trim() || undefined,
          valueNumeric: row.valueNumeric.trim() === '' ? null : Number(row.valueNumeric),
          valueText: row.valueText.trim() || undefined,
          unit: row.unit.trim() || undefined,
          referenceMin: row.referenceMin.trim() === '' ? null : Number(row.referenceMin),
          referenceMax: row.referenceMax.trim() === '' ? null : Number(row.referenceMax),
          referenceText: row.referenceText.trim() || undefined,
          comment: row.comment.trim() || undefined,
        }));
      if (payload.length === 0) throw new Error('Add at least one structured result.');
      for (const item of payload) {
        if (!item.parameterName) throw new Error('Every result row needs a parameter name.');
        const hasValue =
          (typeof item.valueNumeric === 'number' && Number.isFinite(item.valueNumeric)) ||
          Boolean(item.valueText && item.valueText.length > 0);
        if (!hasValue) throw new Error(`Enter a value for “${item.parameterName}”.`);
        if (
          typeof item.referenceMin === 'number' &&
          typeof item.referenceMax === 'number' &&
          item.referenceMin > item.referenceMax
        ) {
          throw new Error(`Reference minimum cannot exceed the maximum for “${item.parameterName}”.`);
        }
      }
      return api.admin.reports.updateResults(id, payload);
    },
    onSuccess: ({ report: updated }) => {
      setRows(updated.results.map(fromResult));
      setResultsError(null);
      toast.success('Structured results saved');
      invalidate();
    },
    onError: (error) => setResultsError(error instanceof Error ? error.message : 'Results could not be saved.'),
  });

  const publish = useMutation({
    mutationFn: () => api.admin.reports.publish(id),
    onSuccess: () => {
      setPublishOpen(false);
      toast.success('Report published', 'The patient has been notified and can now download the report.');
      invalidate();
    },
    onError: (error) => toast.error('Could not publish report', error instanceof Error ? error.message : undefined),
  });

  const downloadMutation = useMutation({
    mutationFn: () => api.reports.download(id),
    onSuccess: (data) => window.location.assign(data.url),
    onError: (error) => toast.error('Download failed', error instanceof Error ? error.message : undefined),
  });

  const updateRow = (key: string, patch: Partial<EditableResult>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  if (reportQuery.isLoading) return <PageLoader label="Opening report…" />;

  if (reportQuery.isError || !report) {
    return (
      <ErrorState
        title="Report not found"
        message="This report does not exist or could not be loaded."
        onRetry={() => void reportQuery.refetch()}
      />
    );
  }

  const isPublished = report.status === 'published';
  const canPublish = report.status !== 'published' && report.status !== 'superseded';
  const abnormal = rows.filter((row) => {
    const value = row.valueNumeric.trim() === '' ? null : Number(row.valueNumeric);
    const min = row.referenceMin.trim() === '' ? null : Number(row.referenceMin);
    const max = row.referenceMax.trim() === '' ? null : Number(row.referenceMax);
    return value !== null && ((min !== null && value < min) || (max !== null && value > max));
  }).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => navigate('/admin/reports')} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-400 transition hover:text-navy-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to reports
        </button>
        <p className="inline-flex items-center gap-1 text-[10px] font-medium text-navy-400">
          <LockKeyhole className="h-3 w-3 text-brand-500" /> Stored privately · downloads use short-lived signed links
        </p>
      </div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="surface overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-100 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-bold tracking-wide text-navy-500">{report.booking_reference}</span>
              <ReportStatusBadge status={report.status} />
              <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-navy-500">Version {report.version}</span>
            </div>
            <h1 className="mt-2 max-w-2xl truncate text-lg font-extrabold tracking-[-0.02em] text-navy-950">{report.file_name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-navy-400">
              <span className="inline-flex items-center gap-1"><FlaskConical className="h-3 w-3" /> {report.test_names?.join(', ') || 'Laboratory report'}</span>
              <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" /> {formatFileSize(report.file_size)}</span>
              <span>Uploaded {formatDateTime(report.created_at)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" loading={downloadMutation.isPending} loadingText="Preparing download…" onClick={() => downloadMutation.mutate()} leftIcon={<Download className="h-3.5 w-3.5" />}>
              Download file
            </Button>
            <Link to={`/admin/bookings/${report.booking_id}`} className={navButtonClass('outline', 'h-8 rounded-lg px-3 text-[11px]')}>
              Booking <ChevronRight className="h-3 w-3" />
            </Link>
            {canPublish && (
              <Button variant="secondary" size="sm" loading={publish.isPending} onClick={() => setPublishOpen(true)} leftIcon={<Send className="h-3.5 w-3.5" />}>
                Publish report
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-5 py-2.5 text-[10.5px] text-navy-400">
          <span>Patient: <strong className="font-semibold text-navy-700">{report.patient_name ?? '—'}</strong></span>
          {report.patient_email && <span>{report.patient_email}</span>}
          <span>Collection: {formatDate(report.collection_date)}</span>
          {report.published_at && <span className="text-emerald-600">Published {formatDateTime(report.published_at)}</span>}
          {isPublished && <span className="inline-flex items-center gap-1 font-semibold text-emerald-600"><CheckCircle2 className="h-3 w-3" /> Visible to patient</span>}
        </div>
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          {/* Structured results */}
          <div className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <FlaskConical className="h-4 w-4 text-brand-500" /> Structured results
                </h2>
                <p className="mt-0.5 text-[10.5px] text-navy-400">
                  Enter the values from the official report. Flags are computed from the reference range.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {abnormal > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold text-amber-700 ring-1 ring-amber-200">
                    <AlertTriangle className="h-2.5 w-2.5" /> {abnormal} outside range
                  </span>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={locked}
                  onClick={() => setRows((current) => [...current, emptyResult()])}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add row
                </Button>
              </div>
            </div>

            {locked && (
              <p className="border-b border-navy-100 bg-navy-50 px-5 py-2.5 text-[10.5px] text-navy-500">
                This report is {report.status}. Published values are immutable — upload a new report version on the booking
                to make corrections.
              </p>
            )}

            <div className="space-y-3 p-4">
              {rows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-navy-200 px-5 py-8 text-center">
                  <ListPlus className="mx-auto h-6 w-6 text-navy-200" />
                  <p className="mt-2 text-[12.5px] font-semibold text-navy-700">No structured values yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-navy-400">
                    Add each parameter from the laboratory report. These values power patient result trends and the
                    structured results table.
                  </p>
                  {!locked && (
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => setRows([emptyResult()])} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                      Add first row
                    </Button>
                  )}
                </div>
              ) : (
                rows.map((row, index) => (
                  <div key={row.key} className="rounded-xl border border-navy-100 bg-panel p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-navy-300">Parameter {index + 1}</span>
                      {!locked && (
                        <button type="button" onClick={() => setRows((current) => current.filter((entry) => entry.key !== row.key))} className="rounded-md p-1 text-navy-300 transition hover:bg-rose-50 hover:text-rose-600" aria-label="Remove result">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                      <input
                        value={row.parameterName}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { parameterName: event.target.value })}
                        placeholder="Parameter (e.g. Haemoglobin)"
                        className="input h-8 text-[11.5px] xl:col-span-2"
                        aria-label="Parameter name"
                      />
                      <input
                        value={row.testName}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { testName: event.target.value })}
                        placeholder="Test (optional)"
                        className="input h-8 text-[11.5px]"
                        aria-label="Test name"
                      />
                      <input
                        value={row.unit}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { unit: event.target.value })}
                        placeholder="Unit (e.g. g/dL)"
                        className="input h-8 text-[11.5px]"
                        aria-label="Unit"
                      />
                      <input
                        value={row.valueNumeric}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { valueNumeric: event.target.value })}
                        placeholder="Numeric value"
                        inputMode="decimal"
                        className="input h-8 text-[11.5px]"
                        aria-label="Numeric value"
                      />
                      <input
                        value={row.valueText}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { valueText: event.target.value })}
                        placeholder="or text result"
                        className="input h-8 text-[11.5px]"
                        aria-label="Text value"
                      />
                      <input
                        value={row.referenceMin}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { referenceMin: event.target.value })}
                        placeholder="Ref. min"
                        inputMode="decimal"
                        className="input h-8 text-[11.5px]"
                        aria-label="Reference minimum"
                      />
                      <input
                        value={row.referenceMax}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { referenceMax: event.target.value })}
                        placeholder="Ref. max"
                        inputMode="decimal"
                        className="input h-8 text-[11.5px]"
                        aria-label="Reference maximum"
                      />
                      <input
                        value={row.referenceText}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { referenceText: event.target.value })}
                        placeholder="Reference text (optional)"
                        className="input h-8 text-[11.5px] xl:col-span-2"
                        aria-label="Reference text"
                      />
                      <input
                        value={row.comment}
                        disabled={locked}
                        onChange={(event) => updateRow(row.key, { comment: event.target.value })}
                        placeholder="Comment (optional)"
                        className="input h-8 text-[11.5px] xl:col-span-2"
                        aria-label="Comment"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            {!locked && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 bg-navy-50/40 px-5 py-3.5">
                <p className="text-[10.5px] text-navy-400">
                  {rows.filter((row) => row.parameterName.trim()).length} result row
                  {rows.filter((row) => row.parameterName.trim()).length === 1 ? '' : 's'} · saving replaces the current
                  set
                </p>
                <div className="flex items-center gap-2">
                  {resultsError && <p className="max-w-xs text-[10.5px] font-medium text-rose-600">{resultsError}</p>}
                  <Button size="sm" variant="secondary" loading={saveResults.isPending} loadingText="Saving results…" onClick={() => saveResults.mutate()} leftIcon={<Save className="h-3.5 w-3.5" />}>
                    Save results
                  </Button>
                </div>
              </div>
            )}
          </div>

        </div>

        <aside className="space-y-4">
          <div className="surface p-5">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">Publication</h2>
            <div className="mt-3 space-y-2.5 text-[11.5px]">
              <StatusRow label="File uploaded" done />
              <StatusRow label="Structured results" done={report.results.length > 0} hint={`${report.results.length} row(s)`} />
              <StatusRow label="Published" done={isPublished} hint={report.published_at ? formatDate(report.published_at) : undefined} />
            </div>

            {canPublish ? (
              <>
                <Button
                  variant="secondary"
                  className="mt-4 w-full"
                  loading={publish.isPending}
                  onClick={() => setPublishOpen(true)}
                  leftIcon={<Send className="h-4 w-4" />}
                >
                  Publish to patient
                </Button>
                <p className="mt-2 text-[10px] leading-relaxed text-navy-400">
                  Publishing notifies the patient, moves the booking to <strong className="font-semibold text-navy-600">report ready</strong> and
                  supersedes any previously published version of this booking.
                </p>
              </>
            ) : (
              <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2.5 text-[10.5px] leading-relaxed text-emerald-800">
                <p className="flex items-center gap-1 font-semibold"><FileCheck2 className="h-3.5 w-3.5" /> {isPublished ? 'This version is live' : 'This version was superseded'}</p>
                <p className="mt-1">{isPublished ? 'The patient can access this report and download the official file.' : 'A newer version replaced this report. It remains stored for audit.'}</p>
              </div>
            )}
          </div>

          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Privacy & safety
            </h2>
            <ul className="mt-2.5 space-y-2 text-[10.5px] leading-relaxed text-navy-500">
              <li>• The report file is stored privately and served only through short-lived signed links.</li>
              <li>• Structured values are entered manually by laboratory staff and reviewed before publication.</li>
              <li>• Nothing is shown to the patient until you publish the report.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-navy-100 bg-surface p-4 text-[10.5px] leading-relaxed text-navy-400">
            <p>Report ID</p>
            <p className="mt-0.5 break-all font-mono text-[9.5px] text-navy-600">{report.id}</p>
            <p className="mt-2">Last updated</p>
            <p className="mt-0.5 font-medium text-navy-600">{formatDateTime(report.updated_at ?? report.created_at)}</p>
          </div>
        </aside>
      </div>

      <Modal
        open={publishOpen}
        onClose={() => {
          if (!publish.isPending) setPublishOpen(false);
        }}
        title="Publish report to patient?"
        description="Review the details below before making this report visible."
        footer={
          <>
            <Button variant="outline" disabled={publish.isPending} onClick={() => setPublishOpen(false)}>
              Not yet
            </Button>
            <Button
              variant="secondary"
              loading={publish.isPending}
              loadingText="Publishing report…"
              onClick={() => publish.mutate()}
              leftIcon={<Send className="h-4 w-4" />}
            >
              Publish report
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-[11.5px]">
          <div className="rounded-xl border border-navy-100 bg-panel p-3.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-navy-300">Report file</p>
            <p className="mt-0.5 truncate font-semibold text-navy-900">{report.file_name}</p>
            <p className="mt-1 text-[10.5px] text-navy-400">
              {report.patient_name ?? 'Patient'} · {report.booking_reference} · Version {report.version}
            </p>
          </div>
          <div className="rounded-xl border border-navy-100 bg-surface p-3.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-navy-300">What happens next</p>
            <ul className="mt-1.5 space-y-1.5 text-[11px] leading-relaxed text-navy-600">
              <li>• The patient is notified and can view and download this report.</li>
              <li>• The booking is marked <strong className="font-semibold text-navy-800">report ready</strong>.</li>
              <li>• Structured values are frozen and cannot be edited after publishing.</li>
              <li>• Any previously published version for this booking is superseded.</li>
            </ul>
          </div>
          {rows.filter((row) => row.parameterName.trim()).length === 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
              No structured results are saved yet. You can still publish — the patient will see the official file only.
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}

function StatusRow({ label, done, hint }: { label: string; done: boolean; hint?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', done ? 'border-emerald-400 bg-emerald-50 text-emerald-600' : 'border-navy-200 bg-surface text-transparent')}>
        <Check className="h-2.5 w-2.5" />
      </span>
      <span className={cn('flex-1 text-[11.5px]', done ? 'font-semibold text-navy-800' : 'text-navy-400')}>{label}</span>
      {hint && <span className="text-[9.5px] text-navy-400">{hint}</span>}
    </div>
  );
}
