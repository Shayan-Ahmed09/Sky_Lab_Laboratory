import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Clock3,
  FileText,
  FlaskConical,
  HeartPulse,
  MapPin,
  Plus,
  Sparkles,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingMessage, Skeleton } from '@/components/ui/Feedback';
import { BookingStatusBadge, FlagBadge } from '@/components/domain/StatusBadge';
import { BookingTimeline } from '@/components/domain/BookingTimeline';
import {
  BOOKING_STATUS_META,
  cn,
  firstName,
  formatDate,
  formatDateTime,
  formatWindow,
  titleCase,
} from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4 },
};

export default function PatientDashboardPage() {
  const { user, config } = useAuth();
  const analyticsQuery = useQuery({ queryKey: ['patient', 'analytics'], queryFn: () => api.analytics.patient() });

  const data = analyticsQuery.data;
  const counts = data?.counts;
  const activeBooking = counts?.active_booking ?? null;
  const latestReport = counts?.latest_report ?? null;

  const stats = [
    {
      label: 'Pending requests',
      value: counts?.pending_requests ?? 0,
      icon: Clock3,
      tone: 'bg-amber-50 text-amber-600',
      href: '/dashboard/bookings?status=pending_review',
    },
    {
      label: 'Upcoming collections',
      value: counts?.upcoming_appointments ?? 0,
      icon: CalendarDays,
      tone: 'bg-sky-50 text-sky-600',
      href: '/dashboard/bookings',
    },
    {
      label: 'Published reports',
      value: counts?.reports_available ?? 0,
      icon: FileText,
      tone: 'bg-emerald-50 text-emerald-600',
      href: '/dashboard/reports',
    },
    {
      label: 'Unread notifications',
      value: counts?.unread_notifications ?? 0,
      icon: Bell,
      tone: 'bg-indigo-50 text-indigo-600',
      href: '/dashboard/notifications',
    },
  ];

  return (
    <div className="space-y-6">
      <motion.div {...fadeUp} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Patient dashboard</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-[1.9rem]">
            Good to see you, {firstName(user?.fullName)}
          </h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Here is an overview of your bookings, reports and recent laboratory results.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/dashboard/reports" className={navButtonClass('outline')}>
            <FileText className="h-4 w-4" /> My reports
          </Link>
          <Link to="/booking" className={navButtonClass('primary')}>
            <Plus className="h-4 w-4" /> New booking
          </Link>
        </div>
      </motion.div>

      {config?.demoMode && (
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-[11.5px] leading-relaxed text-indigo-800">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            <strong className="font-semibold">Demonstration environment.</strong> You are signed in to a seeded account
            with synthetic bookings and reports. Actions you take are stored locally and do not represent real medical
            records.
          </span>
        </div>
      )}

      {analyticsQuery.isLoading && (
        <div className="surface flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
          <LoadingMessage label="Loading your dashboard…" />
          <span className="text-[11px] text-navy-400">Fetching your bookings, reports and recent results.</span>
        </div>
      )}

      {analyticsQuery.isError ? (
        <ErrorState
          title="Your dashboard could not be loaded"
          message={(analyticsQuery.error as Error)?.message}
          onRetry={() => void analyticsQuery.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat, index) => (
              <motion.div key={stat.label} {...fadeUp} transition={{ duration: 0.4, delay: index * 0.04 }}>
                <Link
                  to={stat.href}
                  className="group flex items-center gap-3.5 rounded-2xl border border-navy-100 bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card"
                >
                  <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', stat.tone)}>
                    <stat.icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    {analyticsQuery.isLoading ? (
                      <Skeleton className="h-6 w-10" />
                    ) : (
                      <span className="block font-display text-[22px] font-extrabold leading-none text-navy-950">{stat.value}</span>
                    )}
                    <span className="mt-1 block truncate text-[11.5px] font-medium text-navy-400">{stat.label}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-navy-200 transition group-hover:text-brand-500" />
                </Link>
              </motion.div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
            <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.1 }} className="surface overflow-hidden">
              <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
                <div>
                  <h2 className="text-[14px] font-bold text-navy-900">Current booking</h2>
                  <p className="mt-0.5 text-[11px] text-navy-400">Your most recent home collection request</p>
                </div>
                <Link to="/dashboard/bookings" className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-800">
                  All bookings <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {analyticsQuery.isLoading ? (
                <div className="space-y-3 p-5">
                  <LoadingMessage label="Loading your current booking…" />
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : activeBooking ? (
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold tracking-wide text-navy-400">{activeBooking.reference}</span>
                        <BookingStatusBadge status={activeBooking.status} />
                      </div>
                      <p className="mt-2 text-[13.5px] font-semibold text-navy-900">{formatDate(activeBooking.collection_date)}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-navy-400">
                        <Clock3 className="h-3 w-3" /> {activeBooking.window_label}
                      </p>
                      <p className="mt-1 max-w-md text-[11.5px] leading-relaxed text-navy-500">
                        {BOOKING_STATUS_META[activeBooking.status].description}
                      </p>
                    </div>
                    <Link to={`/dashboard/bookings/${activeBooking.id}`} className={navButtonClass('outline', 'h-9 rounded-lg px-3 text-[11.5px]')}>
                      View details <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="mt-6 rounded-xl border border-navy-100 bg-panel px-3 py-4 sm:px-4">
                    <BookingTimeline status={activeBooking.status} />
                  </div>
                  <p className="mt-3 text-[10.5px] text-navy-300">Last updated {formatDateTime(activeBooking.updated_at)}</p>
                </div>
              ) : counts?.latest_booking ? (
                <div className="p-5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold tracking-wide text-navy-400">{counts.latest_booking.reference}</span>
                    <BookingStatusBadge status={counts.latest_booking.status} />
                  </div>
                  <p className="mt-2 text-[13px] text-navy-500">
                    Your latest booking on {formatDate(counts.latest_booking.collection_date)} is closed. Published reports
                    remain available in My Reports.
                  </p>
                  <Link to={`/dashboard/bookings/${counts.latest_booking.id}`} className={navButtonClass('outline', 'mt-4 h-9 rounded-lg px-3 text-[11.5px]')}>
                    View booking
                  </Link>
                </div>
              ) : (
                <EmptyState
                  icon={<FlaskConical className="h-6 w-6" />}
                  title="No bookings yet"
                  description="Choose your tests and schedule a home sample collection. The laboratory will review your request first."
                  action={
                    <Link to="/booking" className={navButtonClass('primary')}>
                      <CalendarPlus className="h-4 w-4" /> Book a home collection
                    </Link>
                  }
                />
              )}
            </motion.div>

            <div className="space-y-5">
              <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.14 }} className="surface overflow-hidden">
                <div className="border-b border-navy-100 px-5 py-4">
                  <h2 className="text-[14px] font-bold text-navy-900">Latest report</h2>
                  <p className="mt-0.5 text-[11px] text-navy-400">Most recently published result</p>
                </div>
                {analyticsQuery.isLoading ? (
                  <div className="space-y-2 p-5">
                    <LoadingMessage label="Loading your latest report…" />
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-9 w-full rounded-lg" />
                  </div>
                ) : latestReport ? (
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <FileText className="h-5 w-5" />
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                        Published
                      </span>
                    </div>
                    <p className="mt-3 text-[13px] font-semibold leading-snug text-navy-900">
                      {latestReport.test_names?.split(', ').slice(0, 3).join(', ') || 'Laboratory report'}
                    </p>
                    <p className="mt-1 text-[11px] text-navy-400">
                      {formatDate(latestReport.published_at)} · {latestReport.reference}
                    </p>
                    <Link to={`/dashboard/reports/${latestReport.id}`} className={navButtonClass('secondary', 'mt-4 h-9 w-full rounded-lg text-[11.5px]')}>
                      View report <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : (
                  <EmptyState
                    icon={<FileText className="h-6 w-6" />}
                    title="No reports yet"
                    description="Published reports will appear here once the laboratory completes processing."
                  />
                )}
              </motion.div>

              <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.18 }} className="rounded-2xl border border-navy-100 bg-gradient-to-br from-ink-950 to-ink-800 p-5 text-white">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-300">
                  <TrendingUp className="h-3.5 w-3.5" /> Health insights
                </p>
                <p className="mt-2 text-[13px] font-semibold">Track result trends over time</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-white/50">
                  Structured values from your published reports are charted against their reference ranges.
                </p>
                <Link to="/dashboard/insights" className={navButtonClass('secondary', 'mt-4 h-9 w-full rounded-lg text-[11.5px]')}>
                  Open insights <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>
            </div>
          </div>

          <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.22 }} className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 px-5 py-4">
              <div>
                <h2 className="text-[14px] font-bold text-navy-900">Recent results</h2>
                <p className="mt-0.5 text-[11px] text-navy-400">Latest structured values from published reports</p>
              </div>
              <Link to="/dashboard/insights" className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-800">
                View trends <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {analyticsQuery.isLoading ? (
              <div className="space-y-2 p-5">
                <LoadingMessage label="Loading your recent results…" />
                {[0, 1, 2, 3].map((key) => (
                  <Skeleton key={key} className="h-10 w-full" />
                ))}
              </div>
            ) : (data?.recent_results.length ?? 0) === 0 ? (
              <EmptyState
                icon={<HeartPulse className="h-6 w-6" />}
                title="No results to chart yet"
                description="When a report is published with structured values, your recent results and trends will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base min-w-[600px]">
                  <thead>
                    <tr>
                      <th>Parameter</th>
                      <th>Test</th>
                      <th>Result</th>
                      <th>Reference</th>
                      <th>Flag</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.recent_results.slice(0, 8).map((result) => (
                      <tr key={result.id}>
                        <td className="font-semibold text-navy-900">{result.parameter}</td>
                        <td className="text-[12px] text-navy-400">{result.test_name ?? '—'}</td>
                        <td className="font-semibold">
                          {result.value ?? '—'} {result.unit && <span className="text-[11px] font-normal text-navy-400">{result.unit}</span>}
                        </td>
                        <td className="text-[11.5px] text-navy-400">{result.reference_text ?? '—'}</td>
                        <td><FlagBadge flag={result.flag} /></td>
                        <td className="whitespace-nowrap text-[11.5px] text-navy-400">{formatDate(result.date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>

          <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.26 }} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { to: '/booking', icon: CalendarPlus, title: 'Book a home visit', text: 'Choose tests and a collection window' },
              { to: '/dashboard/reports', icon: FileText, title: 'My reports', text: 'Published results and downloads' },
              { to: '/dashboard/insights', icon: TrendingUp, title: 'Health insights', text: 'Charts and result trends' },
              { to: '/dashboard/profile', icon: UserRound, title: 'Profile', text: 'Contact and collection details' },
            ].map((item) => (
              <Link key={item.to} to={item.to} className="group flex items-center gap-3 rounded-xl border border-navy-100 bg-surface p-3.5 transition hover:border-brand-200 hover:shadow-soft">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-50 text-navy-500 transition group-hover:bg-brand-50 group-hover:text-brand-600">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold text-navy-900">{item.title}</span>
                  <span className="block truncate text-[10.5px] text-navy-400">{item.text}</span>
                </span>
              </Link>
            ))}
          </motion.div>
        </>
      )}
    </div>
  );
}
