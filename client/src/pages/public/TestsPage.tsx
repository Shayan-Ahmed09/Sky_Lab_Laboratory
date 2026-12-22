import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock3,
  Droplets,
  FlaskConical,
  Search,
  SlidersHorizontal,
  Sparkles,
  TestTube2,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Skeleton, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { cn, formatCurrency } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

const cardMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35 },
};

export default function TestsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [category, setCategory] = useState(params.get('category') ?? '');
  const [sampleType, setSampleType] = useState(params.get('sampleType') ?? '');
  const debouncedSearch = useDebouncedValue(search, 300);

  const categoriesQuery = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: () => api.tests.categories(),
  });

  const testsQuery = useQuery({
    queryKey: ['public', 'tests', { search: debouncedSearch, category, sampleType }],
    queryFn: () =>
      api.tests.list({
        search: debouncedSearch || undefined,
        category: category || undefined,
        sampleType: sampleType || undefined,
      }),
  });

  const categories = categoriesQuery.data?.categories ?? [];
  const sampleTypes = categoriesQuery.data?.sample_types ?? [];
  const tests = testsQuery.data?.tests ?? [];
  const activeFilters = [category, sampleType, search].filter(Boolean).length;

  const grouped = useMemo(() => {
    const map = new Map<string, typeof tests>();
    for (const test of tests) {
      const key = test.category_name;
      map.set(key, [...(map.get(key) ?? []), test]);
    }
    return [...map.entries()];
  }, [tests]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const onCategory = (id: string) => {
    const next = category === id ? '' : id;
    setCategory(next);
    updateParam('category', next);
  };

  const clearAll = () => {
    setSearch('');
    setCategory('');
    setSampleType('');
    setParams({}, { replace: true });
  };

  return (
    <div className="bg-canvas">
      <section className="relative overflow-hidden border-b border-navy-100 bg-ink-950">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_15%_0%,rgba(32,177,173,0.25),transparent_60%),radial-gradient(50%_100%_at_90%_100%,rgba(99,102,241,0.22),transparent_60%)]" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-[0.06]" />
        <div className="container relative py-12 lg:py-16">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-200">
              <Sparkles className="h-3 w-3" /> Live laboratory catalogue
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-[2.75rem]">
              Find the right test, with clear preparation guidance
            </h1>
            <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-white/60">
              Every listing is managed by the laboratory: sample type, fasting requirements, turnaround time and price.
              Book online and we will collect the sample from your home.
            </p>
          </motion.div>

          <div className="relative mt-8 max-w-2xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                updateParam('search', event.target.value);
              }}
              placeholder="Search by test name, code or description…"
              className="h-[52px] w-full rounded-xl border border-white/15 bg-surface/95 py-3.5 pl-11 pr-11 text-sm text-navy-900 shadow-lift outline-none transition placeholder:text-navy-400 focus:border-brand-300 focus:ring-4 focus:ring-brand-400/20"
              aria-label="Search tests"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  updateParam('search', '');
                }}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-navy-400 hover:bg-navy-100 hover:text-navy-700"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="container py-8 lg:py-10">
        <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="surface p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[12px] font-bold text-navy-900">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-navy-400" /> Filters
                </p>
                {activeFilters > 0 && (
                  <button type="button" onClick={clearAll} className="text-[11px] font-semibold text-brand-700 hover:text-brand-800">
                    Clear all
                  </button>
                )}
              </div>

              <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-400">Category</p>
              <div className="mt-2 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('');
                    updateParam('category', '');
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium transition',
                    !category ? 'bg-brand-50 text-brand-800' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-900',
                  )}
                >
                  All categories
                  <span className="text-[10.5px] font-semibold text-navy-300">{testsQuery.data?.tests.length ?? '—'}</span>
                </button>
                {categories.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onCategory(item.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium transition',
                      category === item.id ? 'bg-brand-50 text-brand-800' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-900',
                    )}
                  >
                    <span className="truncate">{item.name}</span>
                    <span className="shrink-0 text-[10.5px] font-semibold text-navy-300">{item.test_count}</span>
                  </button>
                ))}
              </div>

              <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-400">Sample type</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sampleTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      const next = sampleType === type ? '' : type;
                      setSampleType(next);
                      updateParam('sampleType', next);
                    }}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                      sampleType === type
                        ? 'border-brand-300 bg-brand-50 text-brand-800'
                        : 'border-navy-200 bg-surface text-navy-500 hover:border-navy-300 hover:text-navy-800',
                    )}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-surface p-4">
              <p className="flex items-center gap-1.5 text-[12px] font-bold text-brand-800">
                <TestTube2 className="h-4 w-4" /> Not sure what to book?
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-navy-500">
                Start with a general screening panel and your doctor can guide further testing.
              </p>
              <Link to="/booking" className={navButtonClass('secondary', 'mt-3 h-9 w-full rounded-lg text-xs')}>
                Book a home visit
              </Link>
            </div>
          </aside>

          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] font-medium text-navy-500">
                {testsQuery.isLoading ? 'Loading tests…' : `${tests.length} test${tests.length === 1 ? '' : 's'} available`}
                {category && (
                  <span className="text-navy-400">
                    {' '}in <span className="font-semibold text-navy-700">{categories.find((item) => item.id === category)?.name ?? 'category'}</span>
                  </span>
                )}
              </p>
              {activeFilters > 0 && (
                <p className="text-[11px] font-medium text-navy-400">{activeFilters} filter{activeFilters === 1 ? '' : 's'} applied</p>
              )}
            </div>

            {testsQuery.isError ? (
              <ErrorState
                title="The catalogue could not be loaded"
                message={(testsQuery.error as Error)?.message}
                onRetry={() => void testsQuery.refetch()}
              />
            ) : testsQuery.isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="rounded-2xl border border-navy-100 bg-surface p-5">
                    <Skeleton className="h-9 w-9 rounded-xl" />
                    <Skeleton className="mt-4 h-4 w-3/4" />
                    <Skeleton className="mt-2 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-2/3" />
                    <Skeleton className="mt-6 h-8 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : tests.length === 0 ? (
              <div className="surface">
                <EmptyState
                  icon={<FlaskConical className="h-6 w-6" />}
                  title="No tests match these filters"
                  description="Try a different search term, category or sample type. The laboratory may also have newer tests available."
                  action={
                    <button type="button" onClick={clearAll} className={navButtonClass('outline')}>
                      Clear filters
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="space-y-8">
                {grouped.map(([groupName, groupTests]) => (
                  <div key={groupName}>
                    <div className="mb-3 flex items-center gap-2">
                      <h2 className="text-[13px] font-bold uppercase tracking-[0.12em] text-navy-500">{groupName}</h2>
                      <span className="h-px flex-1 bg-navy-100" />
                      <span className="text-[10.5px] font-semibold text-navy-300">{groupTests.length}</span>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {groupTests.map((test) => (
                        <motion.div key={test.id} {...cardMotion}>
                          <div className="group flex h-full flex-col rounded-2xl border border-navy-100 bg-surface p-5 shadow-soft transition hover:border-brand-200 hover:shadow-card">
                            <div className="flex items-start justify-between gap-2">
                              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                                <FlaskConical className="h-4 w-4" />
                              </span>
                              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-navy-300">{test.test_code}</span>
                            </div>
                            <h3 className="mt-3.5 text-[14.5px] font-bold leading-snug text-navy-900">{test.name}</h3>
                            <p className="mt-1.5 line-clamp-3 flex-1 text-[12px] leading-relaxed text-navy-400">{test.description}</p>

                            <div className="mt-4 flex flex-wrap gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-semibold text-navy-500 ring-1 ring-navy-100">
                                <Droplets className="h-2.5 w-2.5" /> {test.sample_type}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-semibold text-navy-500 ring-1 ring-navy-100">
                                <Clock3 className="h-2.5 w-2.5" /> {test.turnaround_hours < 24 ? `${test.turnaround_hours}h` : `${Math.round(test.turnaround_hours / 24)}d`}
                              </span>
                              {test.fasting_required && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                                  Fasting {test.fasting_hours ? `${test.fasting_hours}h` : 'required'}
                                </span>
                              )}
                            </div>

                            <div className="mt-4 flex items-center justify-between border-t border-navy-100 pt-3">
                              <span className="text-[13px] font-bold text-navy-900">{formatCurrency(test.price)}</span>
                              <Link
                                to={`/tests/${test.id}`}
                                className="inline-flex items-center gap-1 text-[11.5px] font-bold text-brand-700 transition hover:gap-1.5 hover:text-brand-800"
                              >
                                Details <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
