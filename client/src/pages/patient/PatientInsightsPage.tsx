import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Info,
  LineChart as LineChartIcon,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/services/api';
import { EmptyState, ErrorState, LoadingMessage, Skeleton } from '@/components/ui/Feedback';
import { FlagBadge } from '@/components/domain/StatusBadge';
import { cn, formatDate } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';
import type { ResultSeries } from '@/types';

export default function PatientInsightsPage() {
  const analyticsQuery = useQuery({ queryKey: ['patient', 'analytics'], queryFn: () => api.analytics.patient() });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const series = analyticsQuery.data?.series ?? [];
  const active: ResultSeries | undefined = series.find((item) => item.key === selectedKey) ?? series[0];

  const chart = useMemo(() => {
    if (!active) return { data: [], domain: [0, 1] as [number, number] };
    const data = active.points.map((point) => ({
      ...point,
      label: formatDate(point.date, 'd MMM'),
    }));
    const values = data.map((point) => point.value);
    if (active.referenceMin !== null) values.push(active.referenceMin);
    if (active.referenceMax !== null) values.push(active.referenceMax);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max((max - min) * 0.25, Math.abs(max) * 0.05, 1);
    return { data, domain: [min - pad, max + pad] as [number, number] };
  }, [active]);

  const trend = active ? getTrend(active) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Health insights</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Result trends</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Track structured values from your published reports against the laboratory reference ranges.
          </p>
        </div>
        <Link to="/dashboard/reports" className={navButtonClass('outline')}>
          My reports <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {analyticsQuery.isError ? (
        <ErrorState
          title="Insights could not be loaded"
          message={(analyticsQuery.error as Error)?.message}
          onRetry={() => void analyticsQuery.refetch()}
        />
      ) : analyticsQuery.isLoading ? (
        <div className="space-y-4">
          <LoadingMessage label="Loading your result trends…" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-[320px] w-full rounded-2xl" />
        </div>
      ) : series.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={<BarChart3 className="h-6 w-6" />}
            title="No chartable results yet"
            description="Insights are generated from numeric structured values in your published reports. Once the laboratory publishes a report with numeric results, trends will appear here."
            action={
              <Link to="/dashboard/reports" className={navButtonClass('primary')}>
                View my reports
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="surface overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <LineChartIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-navy-900">{active?.parameter}</p>
                  <p className="text-[10.5px] text-navy-400">
                    {active?.testName ?? 'Laboratory test'} · {active?.points.length} data point{active?.points.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {series.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKey(item.key)}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold transition',
                      active?.key === item.key ? 'tab-active' : 'bg-navy-50 text-navy-500 hover:bg-navy-100 hover:text-navy-900',
                    )}
                  >
                    {item.parameter}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 px-4 py-5 sm:grid-cols-[1fr_180px] sm:px-5">
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart.data} margin={{ top: 10, right: 12, bottom: 0, left: -12 }}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                    <YAxis domain={chart.domain} tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={false} width={46} />
                    <Tooltip content={<ResultTooltip unit={active?.unit ?? null} />} />
                    {active?.referenceMin !== null && active?.referenceMin !== undefined && active?.referenceMax !== null && active?.referenceMax !== undefined && (
                      <ReferenceArea
                        y1={active.referenceMin}
                        y2={active.referenceMax}
                        fill="#20b1ad"
                        fillOpacity={0.07}
                        stroke="#20b1ad"
                        strokeOpacity={0.18}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#0f766e"
                      strokeWidth={2.4}
                      dot={{ r: 3.2, strokeWidth: 2, fill: 'var(--chart-surface)', stroke: '#0f766e' }}
                      activeDot={{ r: 5, strokeWidth: 2, fill: '#20b1ad', stroke: 'var(--chart-surface)' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-col justify-center gap-3 rounded-xl border border-navy-100 bg-panel p-4">
                <div>
                  <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-navy-400">Latest value</p>
                  <p className="mt-1 font-display text-[26px] font-extrabold leading-none text-navy-950">
                    {active?.latestValue}
                    <span className="ml-1 text-[12px] font-semibold text-navy-400">{active?.unit}</span>
                  </p>
                  <p className="mt-1 text-[10.5px] text-navy-400">{formatDate(active?.latestDate)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <FlagBadge flag={active?.latestFlag ?? 'unknown'} />
                  {trend && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[10px] font-semibold',
                        trend.direction === 'up' ? 'text-amber-600' : trend.direction === 'down' ? 'text-sky-600' : 'text-navy-400',
                      )}
                    >
                      {trend.direction === 'up' ? <TrendingUp className="h-3 w-3" /> : trend.direction === 'down' ? <TrendingDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                      {trend.label}
                    </span>
                  )}
                </div>
                <div className="border-t border-navy-100 pt-2.5">
                  <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-navy-400">Reference</p>
                  <p className="mt-1 text-[11px] font-medium text-navy-600">
                    {active?.referenceText ??
                      (active?.referenceMin !== null || active?.referenceMax !== null
                        ? `${active?.referenceMin ?? '—'} – ${active?.referenceMax ?? '—'} ${active?.unit ?? ''}`
                        : 'Not specified')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {series.map((item) => (
              <motion.button
                key={item.key}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                onClick={() => setSelectedKey(item.key)}
                className={cn(
                  'rounded-xl border bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:shadow-soft',
                  active?.key === item.key ? 'border-brand-300 shadow-soft' : 'border-navy-100',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-navy-900">{item.parameter}</p>
                    <p className="text-[10px] text-navy-400">{item.testName ?? 'Laboratory test'}</p>
                  </div>
                  <FlagBadge flag={item.latestFlag} />
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <p className="font-display text-xl font-extrabold text-navy-950">
                    {item.latestValue}
                    <span className="ml-1 text-[10px] font-semibold text-navy-400">{item.unit}</span>
                  </p>
                  <p className="text-[9.5px] text-navy-400">{formatDate(item.latestDate)}</p>
                </div>
                <div className="mt-3 flex h-8 items-end gap-1">
                  {item.points.slice(-14).map((point, index) => {
                    const values = item.points.slice(-14).map((entry) => entry.value);
                    const min = Math.min(...values);
                    const max = Math.max(...values);
                    const height = max === min ? 50 : 20 + ((point.value - min) / (max - min)) * 80;
                    return (
                      <span
                        key={`${point.date}-${index}`}
                        className={cn('flex-1 rounded-sm', point.flag === 'normal' ? 'bg-brand-300' : 'bg-amber-300')}
                        style={{ height: `${height}%` }}
                      />
                    );
                  })}
                </div>
              </motion.button>
            ))}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-navy-100 bg-surface/70 px-4 py-3 text-[10.5px] leading-relaxed text-navy-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-navy-300" />
            {analyticsQuery.data?.disclaimer}
          </div>
        </>
      )}
    </div>
  );
}

function getTrend(series: ResultSeries): { direction: 'up' | 'down' | 'flat'; label: string } | null {
  if (series.points.length < 2) return null;
  const previous = series.points[series.points.length - 2]!;
  const latest = series.points[series.points.length - 1]!;
  const delta = latest.value - previous.value;
  const pct = previous.value === 0 ? 0 : (delta / Math.abs(previous.value)) * 100;
  if (Math.abs(pct) < 1) return { direction: 'flat', label: 'Stable since last result' };
  return {
    direction: pct > 0 ? 'up' : 'down',
    label: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}% since last result`,
  };
}

function ResultTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: Array<{ payload: { label: string; value: number; flag: string; referenceText: string | null } }>;
  unit: string | null;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]!.payload;
  return (
    <div className="rounded-lg border border-navy-100 bg-surface px-3 py-2 shadow-lift">
      <p className="text-[10px] font-semibold text-navy-400">{point.label}</p>
      <p className="mt-0.5 text-[13px] font-bold text-navy-900">
        {point.value} <span className="text-[10px] font-medium text-navy-400">{unit}</span>
      </p>
      <p className="mt-0.5 text-[9.5px] font-semibold capitalize text-navy-400">{point.flag}{point.referenceText ? ` · ${point.referenceText}` : ''}</p>
    </div>
  );
}
