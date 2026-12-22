import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Filter,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/ui/Feedback';
import { saveBlob } from '@/lib/download';
import { cn, formatDateTime, humanizeAction, titleCase } from '@/lib/utils';

const ENTITY_TYPES = [
  { value: '', label: 'All entities' },
  { value: 'booking', label: 'Booking' },
  { value: 'report', label: 'Report' },
  { value: 'lab_test', label: 'Lab test' },
  { value: 'test_category', label: 'Category' },
  { value: 'collection_slot', label: 'Collection slot' },
  { value: 'app_settings', label: 'Settings' },
  { value: 'profile', label: 'Profile' },
];

const ACTION_GROUPS = [
  { value: '', label: 'All actions' },
  { value: 'booking', label: 'Booking actions' },
  { value: 'report', label: 'Report actions' },
  { value: 'test', label: 'Test actions' },
  { value: 'category', label: 'Category actions' },
  { value: 'slot', label: 'Slot actions' },
  { value: 'slots', label: 'Schedule generation' },
  { value: 'settings', label: 'Settings actions' },
  { value: 'patient', label: 'Patient actions' },
  { value: 'auth', label: 'Authentication' },
];

export default function AdminAuditPage() {
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const debounced = useDebouncedValue(search, 300);
  const pageSize = 20;

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit', { search: debounced, action, entityType, page }],
    queryFn: () =>
      api.admin.audit({
        search: debounced || undefined,
        action: action || undefined,
        entityType: entityType || undefined,
        page,
        pageSize,
      }),
  });

  const data = auditQuery.data;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  const filtersCount = [debounced, action, entityType].filter(Boolean).length;

  const clear = () => {
    setSearch('');
    setAction('');
    setEntityType('');
    setPage(1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await api.admin.exports.audit({
        search: debounced || undefined,
        action: action || undefined,
        entityType: entityType || undefined,
      });
      saveBlob(blob, fileName);
      toast.success('Activity log exported', 'The CSV download has started.');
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
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Audit</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Activity log</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            An append-only record of administrative actions, booking decisions and report publication.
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
            <ShieldCheck className="h-3 w-3 text-brand-500" /> Admin-only · immutable
          </span>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="grid gap-3 border-b border-navy-100 p-4 lg:grid-cols-[1fr_180px_180px_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-300" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search actor, action or entity ID…"
              className="input h-9 pl-9 text-[12px]"
              aria-label="Search audit log"
            />
          </div>
          <select value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} className="input h-9 text-[12px]" aria-label="Filter by action">
            {ACTION_GROUPS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <select value={entityType} onChange={(event) => { setEntityType(event.target.value); setPage(1); }} className="input h-9 text-[12px]" aria-label="Filter by entity type">
            {ENTITY_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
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
          <p className="flex items-center gap-1 border-b border-navy-100 bg-navy-50/50 px-4 py-2 text-[10.5px] font-medium text-navy-400">
            <Filter className="h-3 w-3" /> {filtersCount} filter{filtersCount === 1 ? '' : 's'} applied · {data?.total ?? 0} matching record{(data?.total ?? 0) === 1 ? '' : 's'}
          </p>
        )}

        {auditQuery.isError ? (
          <div className="p-4">
            <ErrorState title="Audit log could not be loaded" message={(auditQuery.error as Error)?.message} onRetry={() => void auditQuery.refetch()} />
          </div>
        ) : auditQuery.isLoading ? (
          <SkeletonTable rows={8} columns={6} label="Loading the audit log…" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-6 w-6" />}
            title="No audit records match"
            description={filtersCount > 0 ? 'Try relaxing the filters or clearing the search.' : 'Administrative actions will be recorded here automatically.'}
            action={filtersCount > 0 ? <Button variant="outline" size="sm" onClick={clear}>Clear filters</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th className="w-[8px]" />
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Entity ID</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => {
                  const open = expanded === log.id;
                  const meta = Object.keys(log.metadata ?? {});
                  return (
                    <Fragment key={log.id}>
                      <tr className={cn(meta.length > 0 && 'cursor-pointer')} onClick={() => meta.length > 0 && setExpanded(open ? null : log.id)}>
                        <td className="pr-0">
                          {meta.length > 0 ? (
                            <ChevronDown className={cn('h-3.5 w-3.5 text-navy-300 transition', open && 'rotate-180')} />
                          ) : (
                            <span className="block h-1.5 w-1.5 rounded-full bg-navy-200" />
                          )}
                        </td>
                        <td className="whitespace-nowrap text-[10.5px] text-navy-400">{formatDateTime(log.created_at)}</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[8.5px] font-bold text-white', log.actor_role === 'admin' ? 'bg-gradient-to-br from-brand-400 to-indigo-500' : 'bg-navy-300')}>
                              {log.actor_role === 'admin' ? <ShieldCheck className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-medium text-navy-700">{log.actor_email ?? 'System'}</p>
                              <p className="text-[9px] uppercase tracking-wider text-navy-300">{log.actor_role ?? 'system'}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="inline-flex items-center rounded-md bg-navy-50 px-2 py-0.5 text-[10.5px] font-semibold text-navy-700">
                            {humanizeAction(log.action)}
                          </span>
                        </td>
                        <td className="text-[10.5px] text-navy-500">{titleCase(log.entity_type)}</td>
                        <td className="max-w-[160px] truncate font-mono text-[9.5px] text-navy-400">{log.entity_id ?? '—'}</td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={6} className="bg-panel px-5 py-3">
                            <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-navy-400">
                              <ClipboardList className="h-3 w-3" /> Metadata
                            </p>
                            <pre className="mt-1.5 overflow-x-auto rounded-lg border border-navy-100 bg-surface p-3 font-mono text-[10px] leading-relaxed text-navy-600">
                              {JSON.stringify(log.metadata ?? {}, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > pageSize && (
          <div className="flex items-center justify-between border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">Page {page} of {totalPages} · {data.total} record{data.total === 1 ? '' : 's'}</p>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} rightIcon={<ChevronRight className="h-3.5 w-3.5" />}>Next</Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-surface/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
        Audit records are written server-side on every privileged mutation. They cannot be edited or deleted through the
        application, and they deliberately exclude report file contents and clinical values.
      </div>
    </div>
  );
}
