import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  Droplets,
  FileCheck2,
  FlaskConical,
  Info,
  LockKeyhole,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { api } from '@/services/api';
import { ErrorState, PageLoader } from '@/components/ui/Feedback';
import { formatCurrency } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

export default function TestDetailPage() {
  const { id = '' } = useParams();
  const testQuery = useQuery({
    queryKey: ['public', 'test', id],
    queryFn: () => api.tests.get(id),
    enabled: Boolean(id),
  });

  const relatedQuery = useQuery({
    queryKey: ['public', 'tests', 'related', testQuery.data?.test.category_id],
    queryFn: () => api.tests.list({ category: testQuery.data!.test.category_id }),
    enabled: Boolean(testQuery.data?.test.category_id),
  });

  if (testQuery.isLoading) return <PageLoader label="Loading test details…" />;

  if (testQuery.isError || !testQuery.data) {
    return (
      <div className="container py-16">
        <ErrorState
          title="Test not available"
          message="This test may have been retired or the link is incorrect. Browse the live catalogue to find an available test."
          onRetry={() => void testQuery.refetch()}
        />
        <div className="mt-6 text-center">
          <Link to="/tests" className={navButtonClass('outline')}>
            <ArrowLeft className="h-4 w-4" /> Back to catalogue
          </Link>
        </div>
      </div>
    );
  }

  const test = testQuery.data.test;
  const related = (relatedQuery.data?.tests ?? []).filter((item) => item.id !== test.id).slice(0, 4);

  return (
    <div className="bg-[#f6f9fc]">
      <div className="container py-8 lg:py-10">
        <nav className="flex items-center gap-1.5 text-[11.5px] font-medium text-navy-400">
          <Link to="/tests" className="transition hover:text-navy-700">Test catalogue</Link>
          <span>/</span>
          <span className="text-navy-600">{test.category_name}</span>
          <span>/</span>
          <span className="truncate text-navy-800">{test.name}</span>
        </nav>

        <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_340px] lg:gap-8">
          <div className="space-y-6">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="surface overflow-hidden">
              <div className="relative border-b border-navy-100 bg-gradient-to-br from-navy-950 to-navy-800 px-6 py-7 sm:px-8">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_90%_0%,rgba(32,177,173,0.3),transparent_60%)]" />
                <div className="relative flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-200">
                        <FlaskConical className="h-3 w-3" /> {test.category_name}
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-white/40">{test.test_code}</span>
                    </div>
                    <h1 className="mt-3 text-[2rem] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[2.35rem]">
                      {test.name}
                    </h1>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">Price</p>
                    <p className="mt-1 font-display text-2xl font-extrabold text-white">{formatCurrency(test.price)}</p>
                  </div>
                </div>
              </div>

              <div className="px-6 py-6 sm:px-8">
                <p className="text-[14.5px] leading-relaxed text-navy-600">{test.description}</p>
                {test.purpose && (
                  <div className="mt-5 rounded-xl border border-navy-100 bg-[#fbfcfe] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-400">Why this test is used</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-navy-600">{test.purpose}</p>
                  </div>
                )}

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {[
                    { icon: Droplets, label: 'Sample type', value: test.sample_type },
                    { icon: Clock3, label: 'Turnaround', value: test.turnaround_hours < 24 ? `${test.turnaround_hours} hours` : `${Math.round(test.turnaround_hours / 24)} days` },
                    { icon: Utensils, label: 'Fasting', value: test.fasting_required ? test.fasting_hours ? `${test.fasting_hours} hours` : 'Required' : 'Not required' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-navy-100 bg-white p-3.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                        <item.icon className="h-4 w-4" />
                      </span>
                      <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-navy-400">{item.label}</p>
                      <p className="mt-0.5 text-[13px] font-bold text-navy-900">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>

            {test.preparation_instructions && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
                <p className="flex items-center gap-2 text-[12.5px] font-bold text-amber-900">
                  <Info className="h-4 w-4" /> Preparation instructions
                </p>
                <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-amber-900/80">
                  {test.preparation_instructions}
                </p>
                <p className="mt-2.5 text-[11px] font-medium text-amber-800/70">
                  Preparation is important for accurate results. Please follow these instructions before collection.
                </p>
              </div>
            )}

            {test.disclaimer && (
              <div className="rounded-2xl border border-navy-100 bg-white p-5">
                <p className="flex items-center gap-2 text-[12.5px] font-bold text-navy-900">
                  <ShieldCheck className="h-4 w-4 text-navy-400" /> Clinical disclaimer
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-navy-500">{test.disclaimer}</p>
              </div>
            )}

            {related.length > 0 && (
              <div>
                <h2 className="text-[13px] font-bold uppercase tracking-[0.12em] text-navy-500">Related tests</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {related.map((item) => (
                    <Link
                      key={item.id}
                      to={`/tests/${item.id}`}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-navy-100 bg-white p-4 transition hover:border-brand-200 hover:shadow-soft"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-navy-900 group-hover:text-brand-700">{item.name}</p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{item.sample_type} · {item.turnaround_hours < 24 ? `${item.turnaround_hours}h` : `${Math.round(item.turnaround_hours / 24)}d`}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-brand-600" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="surface p-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-400">Book this test</p>
              <p className="mt-2 text-[13px] leading-relaxed text-navy-500">
                Add {test.name} to a home collection booking. You can select additional tests before choosing a
                collection window.
              </p>
              <Link to={`/booking?test=${test.id}`} className={navButtonClass('primary', 'mt-4 w-full')}>
                <CalendarPlus className="h-4 w-4" /> Book a home collection
              </Link>
              <Link to="/tests" className={navButtonClass('outline', 'mt-2 w-full')}>
                Browse more tests
              </Link>

              <div className="mt-5 space-y-3 border-t border-navy-100 pt-4">
                {[
                  { icon: LockKeyhole, text: 'Reports stored privately with signed access' },
                  { icon: FileCheck2, text: 'Structured results and official laboratory reports' },
                  { icon: CheckCircle2, text: 'Real-time status updates from collection to publication' },
                ].map((item) => (
                  <p key={item.text} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-navy-500">
                    <item.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
                    {item.text}
                  </p>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-navy-100 bg-white p-4 text-center">
              <p className="text-[11px] font-semibold text-navy-900">Need help choosing?</p>
              <p className="mt-1 text-[11px] leading-relaxed text-navy-400">
                Contact the laboratory at{' '}
                <a href="mailto:support@skylab.health" className="font-semibold text-brand-700">support@skylab.health</a>
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
