import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BrainCircuit,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  Clock3,
  FileWarning,
  FlaskConical,
  Microscope,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '@/services/api';
import { BookingStatusBadge } from '@/components/domain/StatusBadge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { cn, formatDate, formatDateTime, titleCase } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

const STATUS_COLORS: Record<string, string> = {
  pending_review: '#f59e0b',
  approved: '#38bdf8',
  collector_assigned: '#818cf8',
  sample_collected: '#a78bfa',
  received_at_lab: '#22d3ee',
  processing: '#14b8a6',
  report_ready: '#10b981',
  completed: '#059669',
  rejected: '#fb7185',
  cancelled: '#94a3b8',
};

export default function AdminDashboardPage() {
  const analyticsQuery = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => api.admin.analytics() });
  const aiQuery = useQuery({ queryKey: ['admin', 'ai-status'], queryFn: () => api.admin.aiStatus() });

  const data = analyticsQuery.data;
  const overview = data?.overview;
  const charts = data?.charts;

  if (analyticsQuery.isError) {
    return (
      <ErrorState
        title="Dashboard could not be loaded"
        message={(analyticsQuery.error as Error)?.message}
        onRetry={() => void analyticsQuery.refetch()}
      />
    );
  }

  const primaryStats = [
    { label: 'Pending review', value: overview?.pending_bookings ?? 0, icon: ClipboardList, tone: 'bg-amber-50 text-amber-600', href: '/admin/bookings?status=pending_review' },
    { label: "Today's collections", value: overview?.todays_collections ?? 0, icon: CalendarCheck2, tone: 'bg-sky-50 text-sky-600', href: '/admin/bookings' },
    { label: 'Reports to publish', value: overview?.reports_awaiting_publication ?? 0, icon: FileWarning, tone: 'bg-indigo-50 text-indigo-600', href: '/admin/reports' },
    { label: 'Published reports', value: overview?.published_reports ?? 0, icon: FlaskConical, tone: 'bg-emerald-50 text-emerald-600', href: '/admin/reports?status=published' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Administration</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-[1.9rem]">Laboratory overview</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">Operational metrics, the review queue and today’s collection schedule.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/bookings?status=pending_review" className={navButtonClass('outline')}>
            Review queue
          </Link>
          <Link to="/admin/reports" className={navButtonClass('primary')}>
            <FileWarning className="h-4 w-4" /> Reports
          </Link>
        </div>
      </div>

      {aiQuery.data && !aiQuery.data.configured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11.5px] leading-relaxed text-amber-900">
          <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">AI assistance is not configured.</strong> You can still enter structured
            results and publish reports; patients will see the official file and values without an AI explanation. Add
            <code className="mx-1 rounded bg-amber-100 px-1 py-0.5 text-[10px]">AI_API_KEY</code>
            and <code className="mx-1 rounded bg-amber-100 px-1 py-0.5 text-[10px]">AI_MODEL</code> to enable drafts.
          </span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {primaryStats.map((stat, index) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
            <Link to={stat.href} className="group flex items-center gap-3.5 rounded-2xl border border-navy-100 bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card">
              <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', stat.tone)}>
                <stat.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                {analyticsQuery.isLoading ? <Skeleton className="h-6 w-10" /> : <span className="block font-display text-[23px] font-extrabold leading-none text-navy-950">{stat.value}</span>}
                <span className="mt-1 block truncate text-[11.5px] font-medium text-navy-400">{stat.label}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-navy-200 transition group-hover:text-brand-500" />
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total patients', value: overview?.total_patients ?? 0, icon: Users },
          { label: 'Total bookings', value: overview?.total_bookings ?? 0, icon: ClipboardList },
          { label: 'Samples handled', value: overview?.samples_collected ?? 0, icon: Microscope },
          { label: 'Awaiting report upload', value: overview?.reports_awaiting_upload ?? 0, icon: FileWarning },
        ].map((stat) => (
          <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-navy-100 bg-white/70 px-4 py-3">
            <stat.icon className="h-4 w-4 text-navy-300" />
            <div>
              <p className="font-display text-[17px] font-extrabold leading-none text-navy-900">{stat.value}</p>
              <p className="mt-0.5 text-[10px] font-medium text-navy-400">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="surface p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <TrendingUp className="h-4 w-4 text-brand-500" /> Bookings · last 14 days
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Requests created per day</p>
            </div>
          </div>
          <div className="mt-4 h-[230px]">
            {analyticsQuery.isLoading ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts?.bookingsByDay ?? []} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="adminBookings" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#20b1ad" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#20b1ad" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e8eef7" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(value: string) => formatDate(value, 'd MMM')} tick={{ fontSize: 10, fill: '#6c89b0' }} tickLine={false} axisLine={{ stroke: '#e8eef7' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6c89b0' }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #e8eef7', fontSize: 11 }}
                    labelFormatter={(value: string) => formatDate(value, 'd MMM yyyy')}
                    formatter={(value: number) => [`${value} booking${value === 1 ? '' : 's'}`, '']}
                  />
                  <Area type="monotone" dataKey="bookings" stroke="#0f766e" strokeWidth={2.2} fill="url(#adminBookings)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface p-5">
          <h2 className="text-[13px] font-bold text-navy-900">Booking status mix</h2>
          <p className="mt-0.5 text-[10.5px] text-navy-400">All recorded bookings</p>
          <div className="mt-2 h-[230px]">
            {analyticsQuery.isLoading ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : (charts?.bookingsByStatus.length ?? 0) === 0 ? (
              <EmptyState title="No bookings yet" description="Status distribution appears once bookings are created." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts?.bookingsByStatus ?? []}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                    stroke="#fff"
                    strokeWidth={2}
                  >
                    {(charts?.bookingsByStatus ?? []).map((entry) => (
                      <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? '#c9d6e8'} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #e8eef7', fontSize: 11 }}
                    formatter={(value: number, _name, item) => [value, titleCase(String((item.payload as { status: string }).status))]}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5">
            {(charts?.bookingsByStatus ?? []).slice(0, 8).map((entry) => (
              <div key={entry.status} className="flex items-center gap-1.5 text-[9.5px] font-medium text-navy-500">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_COLORS[entry.status] ?? '#c9d6e8' }} />
                <span className="truncate">{titleCase(entry.status)}</span>
                <span className="ml-auto font-semibold text-navy-700">{entry.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <CalendarDays className="h-4 w-4 text-brand-500" /> Today’s schedule
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Home collections scheduled for today</p>
            </div>
            <Link to="/admin/bookings" className="text-[10.5px] font-semibold text-brand-700 hover:text-brand-800">All bookings</Link>
          </div>
          {analyticsQuery.isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-12 w-full" />)}</div>
          ) : (overview?.todays_schedule.length ?? 0) === 0 ? (
            <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No collections today" description="Approved visits for today will appear here." className="py-10" />
          ) : (
            <div className="divide-y divide-navy-100">
              {overview?.todays_schedule.map((item) => (
                <Link key={item.id} to={`/admin/bookings/${item.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-navy-50/60">
                  <div className="w-[86px] shrink-0">
                    <p className="text-[10.5px] font-bold text-navy-900">{item.window_label}</p>
                    <p className="text-[9px] text-navy-400">{formatDate(item.collection_date)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-navy-900">{item.patient_name}</p>
                    <p className="truncate text-[10px] text-navy-400">{item.test_names ?? '—'}</p>
                    {item.assigned_collector && <p className="text-[9.5px] text-brand-700">Collector: {item.assigned_collector}</p>}
                  </div>
                  <BookingStatusBadge status={item.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <Clock3 className="h-4 w-4 text-amber-500" /> Oldest pending requests
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Requests awaiting laboratory review</p>
            </div>
            <Link to="/admin/bookings?status=pending_review" className="text-[10.5px] font-semibold text-brand-700 hover:text-brand-800">Review queue</Link>
          </div>
          {analyticsQuery.isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-12 w-full" />)}</div>
          ) : (overview?.pending_queue.length ?? 0) === 0 ? (
            <EmptyState icon={<Sparkles className="h-5 w-5" />} title="Review queue is clear" description="New booking requests will appear here." className="py-10" />
          ) : (
            <div className="divide-y divide-navy-100">
              {overview?.pending_queue.map((item) => (
                <Link key={item.id} to={`/admin/bookings/${item.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-navy-50/60">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[11.5px] font-semibold text-navy-900">{item.patient_name}</p>
                      <span className="font-mono text-[9px] font-semibold text-navy-300">{item.reference}</span>
                    </div>
                    <p className="truncate text-[10px] text-navy-400">{item.test_names ?? '—'}</p>
                    <p className="text-[9.5px] text-navy-300">{item.city} · {formatDate(item.collection_date)} · {item.window_label}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-amber-600">Waiting</p>
                    <p className="text-[9px] text-navy-400">{formatDateTime(item.created_at)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface p-5">
          <h2 className="text-[13px] font-bold text-navy-900">Most requested categories</h2>
          <p className="mt-0.5 text-[10.5px] text-navy-400">Based on tests included in bookings</p>
          <div className="mt-4 h-[200px]">
            {(charts?.popularCategories.length ?? 0) === 0 ? (
              <EmptyState title="No category data" description="Category demand appears once bookings include tests." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.popularCategories ?? []} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 12 }}>
                  <CartesianGrid stroke="#e8eef7" strokeDasharray="3 5" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: '#6c89b0' }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="category" width={96} tick={{ fontSize: 10, fill: '#375477' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e8eef7', fontSize: 11 }} />
                  <Bar dataKey="count" fill="#20b1ad" radius={[0, 6, 6, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface p-5">
          <h2 className="text-[13px] font-bold text-navy-900">Report publications by week</h2>
          <p className="mt-0.5 text-[10.5px] text-navy-400">Published report versions</p>
          <div className="mt-4 h-[200px]">
            {(charts?.publicationsByWeek.length ?? 0) === 0 ? (
              <EmptyState title="No publications yet" description="Weekly publication volume appears once reports are published." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.publicationsByWeek ?? []} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="#e8eef7" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="week" tickFormatter={(value: string) => formatDate(value, 'd MMM')} tick={{ fontSize: 10, fill: '#6c89b0' }} tickLine={false} axisLine={{ stroke: '#e8eef7' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6c89b0' }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e8eef7', fontSize: 11 }} labelFormatter={(value: string) => `Week of ${formatDate(value)}`} />
                  <Bar dataKey="count" fill="#818cf8" radius={[6, 6, 0, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
