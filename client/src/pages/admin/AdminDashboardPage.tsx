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
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  FileWarning,
  FlaskConical,
  ListChecks,
  Microscope,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { BookingStatusBadge, ReportStatusBadge } from '@/components/domain/StatusBadge';
import {
  EmptyState,
  ErrorState,
  LoadingMessage,
  SectionLoader,
  Skeleton,
  SkeletonTable,
} from '@/components/ui/Feedback';
import { cn, formatDate, formatDateTime, initials, titleCase } from '@/lib/utils';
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

  const data = analyticsQuery.data;
  const overview = data?.overview;
  const charts = data?.charts;
  const loading = analyticsQuery.isLoading;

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
    { label: 'Reports to publish', value: overview?.pending_reports ?? 0, icon: FileWarning, tone: 'bg-indigo-50 text-indigo-600', href: '/admin/reports' },
    { label: 'Published reports', value: overview?.published_reports ?? 0, icon: FlaskConical, tone: 'bg-emerald-50 text-emerald-600', href: '/admin/reports?status=published' },
  ];

  const secondaryStats = [
    { label: 'Total patients', value: overview?.total_patients ?? 0, icon: Users },
    { label: 'Total tests', value: overview?.total_tests ?? 0, icon: FlaskConical },
    { label: 'Total bookings', value: overview?.total_bookings ?? 0, icon: ClipboardList },
    { label: 'Confirmed bookings', value: overview?.confirmed_bookings ?? 0, icon: CheckCircle2 },
    { label: 'Completed bookings', value: overview?.completed_bookings ?? 0, icon: Microscope },
    { label: 'Cancelled bookings', value: overview?.cancelled_bookings ?? 0, icon: XCircle },
    { label: 'Awaiting report upload', value: overview?.reports_awaiting_upload ?? 0, icon: FileWarning },
    { label: 'Samples handled', value: overview?.samples_collected ?? 0, icon: Microscope },
  ];

  const pendingTasks = [
    {
      label: 'Booking requests awaiting review',
      count: overview?.pending_bookings ?? 0,
      href: '/admin/bookings?status=pending_review',
      icon: ClipboardList,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Reports waiting for publication',
      count: overview?.pending_reports ?? 0,
      href: '/admin/reports',
      icon: FileWarning,
      tone: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Processed bookings without a report',
      count: overview?.reports_awaiting_upload ?? 0,
      href: '/admin/bookings?status=report_ready',
      icon: FileText,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Payments awaiting verification',
      count: overview?.payments_awaiting_verification ?? 0,
      href: '/admin/payments',
      icon: Wallet,
      tone: 'bg-emerald-50 text-emerald-700',
    },
  ].filter((task) => task.count > 0);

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

      {loading && (
        <div className="surface flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
          <LoadingMessage label="Loading the laboratory overview…" />
          <span className="text-[11px] text-navy-400">Fetching counts, today’s schedule, queues and trend charts.</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {primaryStats.map((stat, index) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
            <Link to={stat.href} className="group flex items-center gap-3.5 rounded-2xl border border-navy-100 bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card">
              <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', stat.tone)}>
                <stat.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                {loading ? <Skeleton className="h-6 w-10" /> : <span className="block font-display text-[23px] font-extrabold leading-none text-navy-950">{stat.value}</span>}
                <span className="mt-1 block truncate text-[11.5px] font-medium text-navy-400">{stat.label}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-navy-200 transition group-hover:text-brand-500" />
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {secondaryStats.map((stat) => (
          <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-navy-100 bg-surface/70 px-4 py-3">
            <stat.icon className="h-4 w-4 text-navy-300" />
            <div className="min-w-0">
              {loading ? (
                <Skeleton className="h-4 w-8" />
              ) : (
                <p className="font-display text-[17px] font-extrabold leading-none text-navy-900">{stat.value}</p>
              )}
              <p className="mt-0.5 truncate text-[10px] font-medium text-navy-400">{stat.label}</p>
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
            {loading ? (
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
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(value: string) => formatDate(value, 'd MMM')} tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid var(--chart-tooltip-border)', background: 'var(--chart-tooltip-bg)', color: 'var(--chart-tooltip-text)', fontSize: 11 }}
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
            {loading ? (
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
                    stroke="var(--chart-surface)"
                    strokeWidth={2}
                  >
                    {(charts?.bookingsByStatus ?? []).map((entry) => (
                      <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? '#c9d6e8'} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid var(--chart-tooltip-border)', background: 'var(--chart-tooltip-bg)', color: 'var(--chart-tooltip-text)', fontSize: 11 }}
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

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <ListChecks className="h-4 w-4 text-amber-500" /> Pending tasks
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Work that needs attention across the laboratory</p>
            </div>
          </div>
          {loading ? (
            <SectionLoader label="Checking the queue…" />
          ) : pendingTasks.length === 0 ? (
            <EmptyState icon={<Sparkles className="h-5 w-5" />} title="Everything is up to date" description="No bookings, reports or payments are waiting for action." className="py-10" />
          ) : (
            <div className="divide-y divide-navy-100">
              {pendingTasks.map((task) => (
                <Link key={task.label} to={task.href} className="flex items-center gap-3 px-5 py-3 transition hover:bg-navy-50/60">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', task.tone)}>
                    <task.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-navy-800">{task.label}</span>
                  <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-bold text-navy-700">{task.count}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-navy-300" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="surface p-5">
          <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
            <Settings className="h-4 w-4 text-brand-500" /> Quick actions
          </h2>
          <p className="mt-0.5 text-[10.5px] text-navy-400">Jump to the most common administrative workflows</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Link to="/admin/bookings?status=pending_review" className={navButtonClass('outline', 'justify-center text-[11px]')}>
              <ClipboardList className="h-3.5 w-3.5" /> Review bookings
            </Link>
            <Link to="/admin/reports" className={navButtonClass('outline', 'justify-center text-[11px]')}>
              <FileWarning className="h-3.5 w-3.5" /> Report pipeline
            </Link>
            <Link to="/admin/tests" className={navButtonClass('outline', 'justify-center text-[11px]')}>
              <FlaskConical className="h-3.5 w-3.5" /> Manage tests
            </Link>
            <Link to="/admin/patients" className={navButtonClass('outline', 'justify-center text-[11px]')}>
              <Users className="h-3.5 w-3.5" /> Patient directory
            </Link>
            <Link to="/admin/payments" className={navButtonClass('outline', 'justify-center text-[11px]')}>
              <Wallet className="h-3.5 w-3.5" /> Payments
            </Link>
            <Link to="/admin/audit" className={navButtonClass('outline', 'justify-center text-[11px]')}>
              <Clock3 className="h-3.5 w-3.5" /> Activity log
            </Link>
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
          {loading ? (
            <SkeletonTable rows={3} columns={3} label="Loading today’s schedule…" />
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
          {loading ? (
            <SkeletonTable rows={3} columns={3} label="Loading the review queue…" />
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

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="surface overflow-hidden xl:col-span-1">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <ClipboardList className="h-4 w-4 text-brand-500" /> Recent bookings
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Latest collection requests</p>
            </div>
            <Link to="/admin/bookings" className="text-[10.5px] font-semibold text-brand-700 hover:text-brand-800">View all</Link>
          </div>
          {loading ? (
            <SkeletonTable rows={4} columns={3} label="Loading recent bookings…" />
          ) : (overview?.recent_bookings.length ?? 0) === 0 ? (
            <EmptyState title="No bookings yet" description="New booking requests will appear here." className="py-8" />
          ) : (
            <div className="divide-y divide-navy-100">
              {overview?.recent_bookings.map((item) => (
                <Link key={item.id} to={`/admin/bookings/${item.id}`} className="flex items-center gap-3 px-5 py-2.5 transition hover:bg-navy-50/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-navy-900">{item.patient_name}</p>
                    <p className="truncate text-[9.5px] text-navy-400">{item.reference} · {formatDate(item.collection_date)}</p>
                  </div>
                  <BookingStatusBadge status={item.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="surface overflow-hidden xl:col-span-1">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <Users className="h-4 w-4 text-brand-500" /> Recent patients
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Newest registered accounts</p>
            </div>
            <Link to="/admin/patients" className="text-[10.5px] font-semibold text-brand-700 hover:text-brand-800">View all</Link>
          </div>
          {loading ? (
            <SkeletonTable rows={4} columns={2} label="Loading recent patients…" />
          ) : (overview?.recent_patients.length ?? 0) === 0 ? (
            <EmptyState title="No patients yet" description="Patient accounts appear here after sign-up." className="py-8" />
          ) : (
            <div className="divide-y divide-navy-100">
              {overview?.recent_patients.map((patient) => (
                <Link key={patient.id} to={`/admin/patients/${patient.id}`} className="flex items-center gap-3 px-5 py-2.5 transition hover:bg-navy-50/60">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-indigo-500 text-[10px] font-bold text-white">
                    {initials(patient.full_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-navy-900">{patient.full_name}</p>
                    <p className="truncate text-[9.5px] text-navy-400">{patient.email ?? '—'}{patient.city ? ` · ${patient.city}` : ''}</p>
                  </div>
                  <span className="shrink-0 text-[9px] text-navy-300">{formatDate(patient.created_at, 'd MMM')}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="surface overflow-hidden xl:col-span-1">
          <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900">
                <FileText className="h-4 w-4 text-brand-500" /> Recent reports
              </h2>
              <p className="mt-0.5 text-[10.5px] text-navy-400">Latest uploaded report files</p>
            </div>
            <Link to="/admin/reports" className="text-[10.5px] font-semibold text-brand-700 hover:text-brand-800">View all</Link>
          </div>
          {loading ? (
            <SkeletonTable rows={4} columns={3} label="Loading recent reports…" />
          ) : (overview?.recent_reports.length ?? 0) === 0 ? (
            <EmptyState title="No reports yet" description="Uploaded reports appear here." className="py-8" />
          ) : (
            <div className="divide-y divide-navy-100">
              {overview?.recent_reports.map((report) => (
                <Link key={report.id} to={`/admin/reports/${report.id}`} className="flex items-center gap-3 px-5 py-2.5 transition hover:bg-navy-50/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-navy-900">{report.file_name}</p>
                    <p className="truncate text-[9.5px] text-navy-400">{report.patient_name} · {report.booking_reference} · v{report.version}</p>
                  </div>
                  <ReportStatusBadge status={report.status} />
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
            {loading ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : (charts?.popularCategories.length ?? 0) === 0 ? (
              <EmptyState title="No category data" description="Category demand appears once bookings include tests." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.popularCategories ?? []} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 12 }}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="category" width={96} tick={{ fontSize: 10, fill: 'var(--chart-tick-strong)' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--chart-tooltip-border)', background: 'var(--chart-tooltip-bg)', color: 'var(--chart-tooltip-text)', fontSize: 11 }} />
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
            {loading ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : (charts?.publicationsByWeek.length ?? 0) === 0 ? (
              <EmptyState title="No publications yet" description="Weekly publication volume appears once reports are published." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.publicationsByWeek ?? []} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="week" tickFormatter={(value: string) => formatDate(value, 'd MMM')} tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={{ stroke: 'var(--chart-grid)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--chart-tick)' }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--chart-tooltip-border)', background: 'var(--chart-tooltip-bg)', color: 'var(--chart-tooltip-text)', fontSize: 11 }} labelFormatter={(value: string) => `Week of ${formatDate(value)}`} />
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
