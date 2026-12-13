import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  FlaskConical,
  Info,
  ListPlus,
  LockKeyhole,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Field';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { ReportStatusBadge } from '@/components/domain/StatusBadge';
import { cn, formatDate, formatDateTime, formatFileSize, titleCase } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { AiExplanation, ReportResult } from '@/types';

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

type AiForm = {
  summary: string;
  observations: string;
  outOfRange: string;
  limitations: string;
  questions: string;
  disclaimer: string;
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

function fromApproved(explanation: AiExplanation | null): AiForm {
  return {
    summary: explanation?.summary ?? '',
    observations: (explanation?.observations ?? []).join('\n'),
    outOfRange: (explanation?.out_of_range_explanations ?? []).join('\n'),
    limitations: (explanation?.limitations ?? []).join('\n'),
    questions: (explanation?.suggested_questions_for_the_doctor ?? []).join('\n'),
    disclaimer:
      explanation?.medical_disclaimer ??
      'This explanation is for informational purposes only and is not a diagnosis or a substitute for consultation with a qualified doctor.',
  };
}

function toAiExplanation(form: AiForm): AiExplanation {
  const lines = (value: string) =>
    value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  return {
    summary: form.summary.trim(),
    observations: lines(form.observations),
    out_of_range_explanations: lines(form.outOfRange),
    limitations: lines(form.limitations),
    suggested_questions_for_the_doctor: lines(form.questions),
    medical_disclaimer: form.disclaimer.trim(),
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
  const aiStatusQuery = useQuery({ queryKey: ['admin', 'ai-status'], queryFn: () => api.admin.aiStatus() });

  const [rows, setRows] = useState<EditableResult[]>([]);
  const [aiForm, setAiForm] = useState<AiForm>(fromApproved(null));
  const [aiTouched, setAiTouched] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const report = reportQuery.data?.report;
  const locked = Boolean(report && ['published', 'superseded'].includes(report.status));

  useEffect(() => {
    if (!report) return;
    setRows(report.results.map(fromResult));
    setAiForm(fromApproved(report.ai_draft ?? report.ai_approved));
    setAiTouched(false);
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

  const generateAi = useMutation({
    mutationFn: () => api.admin.reports.generateAi(id),
    onSuccess: ({ report: updated }) => {
      setAiForm(fromApproved(updated.ai_draft ?? updated.ai_approved));
      setAiTouched(false);
      setAiError(null);
      toast.success('AI draft generated', 'Review and edit the draft before approving it.');
      invalidate();
    },
    onError: (error) => setAiError(error instanceof Error ? error.message : 'The AI draft could not be generated.'),
  });

  const saveDraft = useMutation({
    mutationFn: () => {
      const draft = toAiExplanation(aiForm);
      if (!draft.summary) throw new Error('Write a patient-friendly summary before saving the draft.');
      return api.admin.reports.saveDraft(id, draft);
    },
    onSuccess: () => {
      toast.success('Draft saved for review');
      setAiTouched(false);
      setAiError(null);
      invalidate();
    },
    onError: (error) => setAiError(error instanceof Error ? error.message : 'The draft could not be saved.'),
  });

  const approve = useMutation({
    mutationFn: () => {
      const draft = toAiExplanation(aiForm);
      if (!draft.summary) throw new Error('Write or generate a summary before approving.');
      return api.admin.reports.approveAi(id, draft);
    },
    onSuccess: () => {
      toast.success('Explanation approved', 'The report is ready to publish to the patient.');
      setAiTouched(false);
      setAiError(null);
      invalidate();
    },
    onError: (error) => setAiError(error instanceof Error ? error.message : 'The explanation could not be approved.'),
  });

  const publish = useMutation({
    mutationFn: () => api.admin.reports.publish(id),
    onSuccess: () => {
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

  const aiConfigured = aiStatusQuery.data?.configured ?? false;
  const hasDraft = Boolean(report.ai_draft);
  const isApproved = Boolean(report.ai_approved);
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
            <Button variant="outline" size="sm" loading={downloadMutation.isPending} onClick={() => downloadMutation.mutate()} leftIcon={<Download className="h-3.5 w-3.5" />}>
              Download file
            </Button>
            <Link to={`/admin/bookings/${report.booking_id}`} className={navButtonClass('outline', 'h-8 rounded-lg px-3 text-[11px]')}>
              Booking <ChevronRight className="h-3 w-3" />
            </Link>
            {canPublish && (
              <Button variant="secondary" size="sm" loading={publish.isPending} onClick={() => publish.mutate()} leftIcon={<Send className="h-3.5 w-3.5" />}>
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

      {report.status === 'ai_review_pending' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-[11.5px] leading-relaxed text-indigo-800">
          <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">AI draft awaiting review.</strong> AI-assisted explanations are never shown to
            patients until an administrator edits and explicitly approves them.
          </span>
        </div>
      )}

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
                    Add each parameter from the laboratory report. These values power patient insights and the AI
                    explanation.
                  </p>
                  {!locked && (
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => setRows([emptyResult()])} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                      Add first row
                    </Button>
                  )}
                </div>
              ) : (
                rows.map((row, index) => (
                  <div key={row.key} className="rounded-xl border border-navy-100 bg-[#fbfcfe] p-3">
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
                  <Button size="sm" variant="secondary" loading={saveResults.isPending} onClick={() => saveResults.mutate()} leftIcon={<Save className="h-3.5 w-3.5" />}>
                    Save results
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* AI review */}
          <div className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                  <BrainCircuit className="h-4 w-4 text-brand-500" /> AI-assisted explanation
                </h2>
                <p className="mt-0.5 text-[10.5px] text-navy-400">
                  Generated only from structured values — no patient identifiers are sent. Requires your approval.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isApproved && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                    <ShieldCheck className="h-2.5 w-2.5" /> Approved
                  </span>
                )}
                {!locked && (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={generateAi.isPending}
                    disabled={!aiConfigured || report.results.length === 0}
                    onClick={() => generateAi.mutate()}
                    leftIcon={<Wand2 className="h-3.5 w-3.5" />}
                  >
                    {hasDraft ? 'Regenerate' : 'Generate draft'}
                  </Button>
                )}
              </div>
            </div>

            {!aiConfigured && (
              <div className="m-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] leading-relaxed text-amber-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong className="font-semibold">AI provider is not configured.</strong> Generate is unavailable, but you
                  can still write an explanation manually below and approve it, or publish the report without any AI
                  explanation. Configure <code className="rounded bg-amber-100 px-1">AI_API_KEY</code> and{' '}
                  <code className="rounded bg-amber-100 px-1">AI_MODEL</code> on the server to enable generation.
                </span>
              </div>
            )}

            {aiError && <p className="mx-4 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">{aiError}</p>}

            {!hasDraft && !isApproved && aiConfigured ? (
              <div className="px-5 py-8 text-center">
                <BrainCircuit className="mx-auto h-7 w-7 text-navy-200" />
                <p className="mt-2 text-[12.5px] font-semibold text-navy-700">No draft yet</p>
                <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-navy-400">
                  {report.results.length === 0
                    ? 'Save structured results first, then generate a patient-friendly explanation.'
                    : 'Generate an AI-assisted draft, then review every statement before approving it.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4 px-5 py-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-navy-50 px-3 py-2 text-[10px] text-navy-500">
                  <Sparkles className="h-3 w-3 text-brand-500" />
                  <span>
                    {report.ai_provider ? `${titleCase(report.ai_provider)}` : 'Manual entry'}
                    {report.ai_model ? ` · ${report.ai_model}` : ''}
                    {report.ai_generated_at ? ` · generated ${formatDateTime(report.ai_generated_at)}` : ''}
                  </span>
                  {isApproved && <span className="ml-auto font-semibold text-emerald-600">Approved explanation is patient-visible</span>}
                </div>

                <Textarea
                  label="Patient-friendly summary"
                  required
                  className="min-h-[110px] text-[12px]"
                  value={aiForm.summary}
                  disabled={locked}
                  onChange={(event) => {
                    setAiTouched(true);
                    setAiForm({ ...aiForm, summary: event.target.value });
                  }}
                  placeholder="Summarise the report in plain language without diagnosing…"
                />

                <div className="grid gap-4 lg:grid-cols-2">
                  <AiListEditor
                    label="Key observations"
                    hint="One per line"
                    icon={Stethoscope}
                    value={aiForm.observations}
                    disabled={locked}
                    onChange={(value) => {
                      setAiTouched(true);
                      setAiForm({ ...aiForm, observations: value });
                    }}
                  />
                  <AiListEditor
                    label="Values outside range"
                    hint="One explanation per line"
                    icon={AlertTriangle}
                    value={aiForm.outOfRange}
                    disabled={locked}
                    onChange={(value) => {
                      setAiTouched(true);
                      setAiForm({ ...aiForm, outOfRange: value });
                    }}
                  />
                  <AiListEditor
                    label="Limitations"
                    hint="One per line"
                    icon={Info}
                    value={aiForm.limitations}
                    disabled={locked}
                    onChange={(value) => {
                      setAiTouched(true);
                      setAiForm({ ...aiForm, limitations: value });
                    }}
                  />
                  <AiListEditor
                    label="Questions for the doctor"
                    hint="One per line"
                    icon={Stethoscope}
                    value={aiForm.questions}
                    disabled={locked}
                    onChange={(value) => {
                      setAiTouched(true);
                      setAiForm({ ...aiForm, questions: value });
                    }}
                  />
                </div>

                <Textarea
                  label="Medical disclaimer"
                  className="min-h-[70px] text-[11.5px]"
                  value={aiForm.disclaimer}
                  disabled={locked}
                  onChange={(event) => {
                    setAiTouched(true);
                    setAiForm({ ...aiForm, disclaimer: event.target.value });
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-navy-100 pt-3">
                  {isApproved && (
                    <details className="text-[10.5px] text-navy-400">
                      <summary className="cursor-pointer font-semibold text-navy-500">View approved version</summary>
                      <div className="mt-2 space-y-1 rounded-lg bg-navy-50 px-3 py-2">
                        <p className="font-semibold text-navy-700">{report.ai_approved?.summary}</p>
                        {(report.ai_approved?.observations ?? []).map((line, index) => (
                          <p key={index} className="text-navy-500">• {line}</p>
                        ))}
                      </div>
                    </details>
                  )}
                  {!isApproved && <span />}
                  {!locked && (
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        loading={saveDraft.isPending}
                        disabled={!aiForm.summary.trim() || !aiTouched}
                        onClick={() => saveDraft.mutate()}
                        leftIcon={<Save className="h-3.5 w-3.5" />}
                      >
                        Save draft
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={approve.isPending}
                        disabled={aiTouched || !aiForm.summary.trim()}
                        onClick={() => approve.mutate()}
                        leftIcon={<Check className="h-3.5 w-3.5" />}
                      >
                        Approve explanation
                      </Button>
                    </div>
                  )}
                </div>
                {aiTouched && !locked && (
                  <p className="text-right text-[10px] text-amber-600">Save or approve your edits to apply them.</p>
                )}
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
              <StatusRow label="Explanation approved" done={isApproved} hint={isApproved ? 'Patient-visible' : 'Optional but recommended'} />
              <StatusRow label="Published" done={isPublished} hint={report.published_at ? formatDate(report.published_at) : undefined} />
            </div>

            {canPublish ? (
              <>
                <Button
                  variant="secondary"
                  className="mt-4 w-full"
                  loading={publish.isPending}
                  onClick={() => publish.mutate()}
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
                <p className="mt-1">{isPublished ? 'The patient can access this report and its approved explanation.' : 'A newer version replaced this report. It remains stored for audit.'}</p>
              </div>
            )}
          </div>

          <div className="surface p-5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-navy-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Privacy & safety
            </h2>
            <ul className="mt-2.5 space-y-2 text-[10.5px] leading-relaxed text-navy-500">
              <li>• The report file is stored privately and served only through short-lived signed links.</li>
              <li>• AI requests contain only test names, values, units and reference ranges — never names, contact details or booking references.</li>
              <li>• Nothing is shown to the patient until you approve the explanation and publish the report.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-navy-100 bg-white p-4 text-[10.5px] leading-relaxed text-navy-400">
            <p>Report ID</p>
            <p className="mt-0.5 break-all font-mono text-[9.5px] text-navy-600">{report.id}</p>
            <p className="mt-2">Last updated</p>
            <p className="mt-0.5 font-medium text-navy-600">{formatDateTime(report.updated_at ?? report.created_at)}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function AiListEditor({
  label,
  hint,
  icon: Icon,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-navy-500">
        <Icon className="h-3 w-3 text-brand-500" /> {label} <span className="font-normal normal-case tracking-normal text-navy-300">· {hint}</span>
      </p>
      <textarea
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="input min-h-[92px] resize-y text-[11.5px]"
        placeholder="One entry per line"
      />
    </div>
  );
}

function StatusRow({ label, done, hint }: { label: string; done: boolean; hint?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', done ? 'border-emerald-400 bg-emerald-50 text-emerald-600' : 'border-navy-200 bg-white text-transparent')}>
        <Check className="h-2.5 w-2.5" />
      </span>
      <span className={cn('flex-1 text-[11.5px]', done ? 'font-semibold text-navy-800' : 'text-navy-400')}>{label}</span>
      {hint && <span className="text-[9.5px] text-navy-400">{hint}</span>}
    </div>
  );
}
