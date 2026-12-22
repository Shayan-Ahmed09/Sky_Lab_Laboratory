import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  FlaskConical,
  Home,
  LockKeyhole,
  Microscope,
  ShieldCheck,
  Sparkles as SparklesIcon,
  Stethoscope,
  Truck,
  UserCheck,
} from 'lucide-react';
const HeroScene = lazy(() => import('@/components/three/HeroScene').then((module) => ({ default: module.HeroScene })));
import { api } from '@/services/api';
import { formatCurrency, cn } from '@/lib/utils';
import { LoadingMessage, Skeleton } from '@/components/ui/Feedback';
import { navButtonClass } from '@/components/ui/button-styles';

const fadeUp = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
};

const steps = [
  {
    icon: FlaskConical,
    title: 'Choose your tests',
    description: 'Browse the live catalogue by category, sample type or preparation requirements and pick exactly what you need.',
  },
  {
    icon: CalendarClock,
    title: 'Schedule a home visit',
    description: 'Select an Asia/Karachi collection window with real availability. Capacity is enforced so slots never overbook.',
  },
  {
    icon: Truck,
    title: 'We collect your sample',
    description: 'A laboratory collector is assigned to your visit. Track every stage from collection to laboratory receipt.',
  },
  {
    icon: FileCheck2,
    title: 'Review your report',
    description: 'Reports are published privately with the official laboratory document and structured results reviewed by staff.',
  },
];

const features = [
  {
    icon: LockKeyhole,
    title: 'Private by default',
    description: 'Report files live in private storage. Access is granted through short-lived signed links after server-side ownership checks.',
    className: 'md:col-span-2',
  },
  {
    icon: ClipboardCheck,
    title: 'Reviewed and approved by staff',
    description: 'Every report is prepared manually by qualified laboratory staff. Structured values and the official document are checked before publication.',
    className: 'md:col-span-2',
  },
  {
    icon: CalendarClock,
    title: 'Capacity-safe scheduling',
    description: 'Every booking is committed inside a transaction that locks the slot and counts active reservations.',
  },
  {
    icon: ShieldCheck,
    title: 'Audited administration',
    description: 'Approvals, status changes, result edits, publications and settings changes are written to an immutable audit log.',
  },
  {
    icon: BadgeCheck,
    title: 'Versioned reports',
    description: 'Corrections create a new version and supersede the old one — published files are never silently overwritten.',
  },
  {
    icon: BellRing,
    title: 'Clear notifications',
    description: 'Patients are notified at each meaningful stage without exposing clinical details in notification text.',
  },
];

const faqs = [
  {
    question: 'How does home sample collection work?',
    answer:
      'After you submit a booking, the laboratory reviews it and assigns a collector. The collector visits during your selected window, verifies your details and collects the required sample. You can follow every status change in your patient dashboard.',
  },
  {
    question: 'When will my report be available?',
    answer:
      'Turnaround depends on the tests you select. Reports appear in My Reports as soon as the laboratory has entered the structured results, uploaded the official report and published it. You will receive a notification.',
  },
  {
    question: 'How are my results prepared?',
    answer:
      'Qualified laboratory staff enter each structured result manually from the official laboratory report and upload the signed document. Reports are only visible to you after they are published, and they are not a substitute for a consultation with your doctor.',
  },
  {
    question: 'Who can see my reports?',
    answer:
      'Only you can see your published reports, and SkyLab administrators who manage the laboratory workflow. Files are stored privately and served through short-lived signed links. Other patients cannot access your records.',
  },
  {
    question: 'Can I cancel or reschedule a booking?',
    answer:
      'You can cancel while a booking is awaiting review or approved and no report has been published, subject to the laboratory’s cancellation policy. After that, contact support so staff can assist you.',
  },
  {
    question: 'Is SkyLab a real medical service?',
    answer:
      'SkyLab is an academic final-year project. It demonstrates a complete diagnostic laboratory workflow using synthetic demonstration data. It is not a real medical service and must not be used for actual diagnosis or treatment.',
  },
];

export default function LandingPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['public', 'catalogue-preview'],
    queryFn: () => api.tests.list(),
  });

  const preview = (data?.tests ?? []).slice(0, 6);

  return (
    <div className="overflow-x-clip">
      {/* Hero */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-hero-glow" />
        <div className="pointer-events-none absolute inset-0 bg-grid-faint bg-grid [mask-image:radial-gradient(75%_65%_at_50%_20%,black,transparent)]" />

        <div className="container relative grid items-center gap-10 pb-16 pt-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-6 lg:pb-24 lg:pt-20">
          <div className="relative z-10">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center gap-2 rounded-full border border-brand-200/70 bg-surface/70 py-1 pl-1 pr-3 text-[11px] font-semibold text-brand-800 shadow-sm backdrop-blur"
            >
              <span className="flex h-5 items-center gap-1 rounded-full bg-brand-500 px-2 text-[9px] font-bold uppercase tracking-wider text-white">
                <SparklesIcon className="h-2.5 w-2.5" /> Reports
              </span>
              Laboratory reports reviewed by qualified staff
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.06 }}
              className="mt-5 max-w-2xl text-[2.65rem] font-extrabold leading-[1.03] tracking-[-0.035em] text-navy-950 sm:text-6xl lg:text-[4.1rem]"
            >
              Diagnostic testing that <span className="text-gradient">comes to you</span>.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.14 }}
              className="mt-6 max-w-xl text-base leading-relaxed text-navy-500 sm:text-[17px]"
            >
              Book laboratory tests, schedule a home sample collection and receive securely published reports with
              structured results and the official laboratory document — all in one calm, guided experience.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.22 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Link to="/booking" className={navButtonClass('primary', 'h-12 rounded-xl px-6 text-[15px]')}>
                Book a home collection <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/tests" className={navButtonClass('outline', 'h-12 rounded-xl px-6 text-[15px]')}>
                Browse the test catalogue
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.35 }}
              className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px] font-medium text-navy-500"
            >
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-brand-500" /> Google sign-in</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-brand-500" /> Private report storage</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-brand-500" /> Real-time status tracking</span>
            </motion.div>
          </div>

          <div className="relative mx-auto w-full max-w-[560px]">
            <div className="relative aspect-[5/4.5] w-full">
              <div className="absolute inset-[4%] rounded-[3rem] bg-gradient-to-br from-brand-200/40 via-transparent to-indigo-200/40 blur-2xl" />
              <Suspense fallback={<div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-br from-brand-200/30 via-transparent to-indigo-200/30" aria-hidden />}>
                <HeroScene />
              </Suspense>

              <motion.div
                initial={{ opacity: 0, x: 18, y: 10 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ delay: 0.5, duration: 0.7 }}
                className="absolute right-0 top-[12%] w-[190px] rounded-2xl border border-surface/70 bg-surface/85 p-3.5 shadow-lift backdrop-blur-md sm:w-[210px]"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <FileCheck2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-navy-900">Report published</p>
                    <p className="text-[9.5px] font-medium text-navy-400">Covered by human review</p>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-navy-100" />
                  <div className="h-1.5 w-4/5 rounded-full bg-navy-100" />
                  <div className="h-1.5 w-3/5 rounded-full bg-brand-200" />
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: -18, y: 10 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ delay: 0.68, duration: 0.7 }}
                className="absolute bottom-[12%] left-0 w-[196px] rounded-2xl border border-surface/70 bg-surface/85 p-3.5 shadow-lift backdrop-blur-md sm:w-[214px]"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                    <Truck className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-navy-900">Collector on the way</p>
                    <p className="text-[9.5px] font-medium text-navy-400">Today · 9:00 – 11:00 AM</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1">
                  {[1, 1, 1, 0].map((done, index) => (
                    <div key={index} className={cn('h-1 flex-1 rounded-full', done ? 'bg-brand-400' : 'bg-navy-100')} />
                  ))}
                </div>
                <p className="mt-1.5 text-[9px] font-semibold uppercase tracking-wider text-brand-600">Sample collected</p>
              </motion.div>
            </div>
          </div>
        </div>

        {/* Capability strip */}
        <div className="container relative pb-14">
          <motion.div {...fadeUp} className="grid divide-y divide-navy-100 overflow-hidden rounded-2xl border border-navy-100 bg-surface/80 shadow-card backdrop-blur sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            {[
              { icon: Home, title: 'Home collection', text: 'Windows across seven days' },
              { icon: Microscope, title: 'Laboratory workflow', text: 'Configurable test catalogue' },
              { icon: LockKeyhole, title: 'Private reports', text: 'Short-lived signed access' },
              { icon: UserCheck, title: 'Human oversight', text: 'Every report reviewed by staff' },
            ].map((item) => (
              <div key={item.title} className="flex items-center gap-3.5 px-5 py-5 sm:px-6">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <item.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-navy-900">{item.title}</p>
                  <p className="mt-0.5 text-[11.5px] text-navy-400">{item.text}</p>
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24 border-y border-navy-100 bg-surface py-20">
        <div className="container">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-600">How it works</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-4xl">
              From booking to report in four clear steps
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-navy-500">
              A guided workflow designed around the patient, with every laboratory action visible and accountable.
            </p>
          </motion.div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {steps.map((step, index) => (
              <motion.div
                key={step.title}
                {...fadeUp}
                transition={{ ...fadeUp.transition, delay: index * 0.06 }}
                className="group relative rounded-2xl border border-navy-100 bg-canvas p-6 transition hover:border-brand-200 hover:bg-surface hover:shadow-card"
              >
                <span className="absolute right-5 top-5 font-display text-4xl font-extrabold text-navy-100 transition group-hover:text-brand-100">
                  0{index + 1}
                </span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink-900 text-brand-300">
                  <step.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-[15px] font-bold text-navy-900">{step.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-navy-500">{step.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Why SkyLab */}
      <section id="why-skylab" className="scroll-mt-24 bg-canvas py-20">
        <div className="container">
          <div className="grid gap-10 lg:grid-cols-[0.86fr_1.14fr] lg:items-center">
            <motion.div {...fadeUp}>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-600">Why SkyLab</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-4xl">
                Designed like a clinical system, not a booking form
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-navy-500">
                Access control, report privacy, slot capacity and auditability are built into the platform — because
                health data deserves more than a pretty dashboard.
              </p>

              <div className="mt-7 space-y-3.5">
                {[
                  'Server-side role and ownership checks on every request',
                  'Row-level security policies as defence in depth',
                  'Structured results and official report files reviewed before publication',
                  'Published reports are immutable; corrections are versioned',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-sm text-navy-600">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
                    {item}
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/tests" className={navButtonClass('primary')}>
                  Explore tests <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className={navButtonClass('outline')}>
                  Sign in to your portal
                </Link>
              </div>
            </motion.div>

            <div className="grid gap-4 sm:grid-cols-2">
              {features.map((feature, index) => (
                <motion.div
                  key={feature.title}
                  {...fadeUp}
                  transition={{ ...fadeUp.transition, delay: index * 0.05 }}
                  className={cn(
                    'rounded-2xl border border-navy-100 bg-surface p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-card',
                    feature.className,
                  )}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-indigo-50 text-brand-700 ring-1 ring-brand-100/70">
                    <feature.icon className="h-[19px] w-[19px]" />
                  </span>
                  <h3 className="mt-3.5 text-[14px] font-bold text-navy-900">{feature.title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-navy-500">{feature.description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Catalogue preview */}
      <section className="border-y border-navy-100 bg-surface py-20">
        <div className="container">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <motion.div {...fadeUp} className="max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-600">Live catalogue</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-4xl">
                Popular diagnostic tests
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-navy-500">
                Every test in the catalogue is managed by the laboratory, including preparation instructions and
                turnaround windows.
              </p>
            </motion.div>
            <Link to="/tests" className={navButtonClass('outline')}>
              View all tests <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {isLoading && (
              <div className="sm:col-span-2 lg:col-span-3">
                <LoadingMessage label="Loading popular tests from the catalogue…" />
              </div>
            )}
            {isLoading
              ? Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="rounded-2xl border border-navy-100 bg-surface p-5">
                    <Skeleton className="h-9 w-9 rounded-xl" />
                    <Skeleton className="mt-4 h-4 w-3/4" />
                    <Skeleton className="mt-2 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-2/3" />
                    <Skeleton className="mt-5 h-3 w-1/2" />
                  </div>
                ))
              : preview.map((test, index) => (
                  <motion.div
                    key={test.id}
                    {...fadeUp}
                    transition={{ ...fadeUp.transition, delay: index * 0.04 }}
                  >
                    <Link
                      to={`/tests/${test.id}`}
                      className="group flex h-full flex-col rounded-2xl border border-navy-100 bg-panel p-5 transition hover:border-brand-200 hover:bg-surface hover:shadow-card"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-brand-600 ring-1 ring-navy-100">
                          <FlaskConical className="h-4 w-4" />
                        </span>
                        <span className="rounded-full bg-navy-100/80 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-navy-500">
                          {test.category_name}
                        </span>
                      </div>
                      <h3 className="mt-3.5 text-[14.5px] font-bold leading-snug text-navy-900 group-hover:text-brand-700">
                        {test.name}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 flex-1 text-[12px] leading-relaxed text-navy-400">{test.description}</p>
                      <div className="mt-4 flex items-center justify-between border-t border-navy-100 pt-3">
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-navy-500">
                          <Clock3 className="h-3.5 w-3.5 text-navy-300" />
                          {test.turnaround_hours < 24 ? `${test.turnaround_hours}h` : `${Math.round(test.turnaround_hours / 24)}d`} turnaround
                        </span>
                        <span className="text-[12px] font-bold text-navy-900">{formatCurrency(test.price)}</span>
                      </div>
                    </Link>
                  </motion.div>
                ))}
          </div>
        </div>
      </section>

      {/* Report preview */}
      <section className="bg-canvas py-20">
        <div className="container grid items-center gap-12 lg:grid-cols-2">
          <motion.div {...fadeUp}>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-600">Reports</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-4xl">
              Results explained clearly, published responsibly
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-navy-500">
              Each report combines the laboratory’s official document with structured values entered and reviewed by
              laboratory staff before publication.
            </p>
            <div className="mt-7 space-y-4">
              {[
                { icon: ClipboardCheck, title: 'Manual data entry', text: 'Structured values are entered directly from the laboratory report by qualified staff.' },
                { icon: UserCheck, title: 'Reviewed before publishing', text: 'Every result is checked before the report becomes visible to the patient.' },
                { icon: ShieldCheck, title: 'Private and secure', text: 'Report files stay in private storage and are delivered through short-lived signed links.' },
              ].map((item) => (
                <div key={item.title} className="flex gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-600 ring-1 ring-navy-100">
                    <item.icon className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-bold text-navy-900">{item.title}</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-navy-500">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div {...fadeUp} className="relative">
            <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-brand-200/40 to-indigo-200/30 blur-2xl" />
            <div className="relative overflow-hidden rounded-2xl border border-navy-100 bg-surface shadow-lift">
              <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900 text-brand-300">
                    <Stethoscope className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[12.5px] font-bold text-navy-900">Complete Blood Count</p>
                    <p className="text-[10px] font-medium text-navy-400">v1 · Published · SKL-261204-8F2A</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                  Published
                </span>
              </div>
              <div className="space-y-3 px-5 py-5">
                {[
                  { name: 'Haemoglobin', value: '14.2 g/dL', flag: 'Normal', tone: 'emerald' },
                  { name: 'Platelets', value: '430 ×10³/µL', flag: 'High', tone: 'amber' },
                  { name: 'White cell count', value: '6.8 ×10³/µL', flag: 'Normal', tone: 'emerald' },
                ].map((row) => (
                  <div key={row.name} className="flex items-center justify-between rounded-xl border border-navy-100 bg-panel px-3.5 py-2.5">
                    <div>
                      <p className="text-[12px] font-semibold text-navy-900">{row.name}</p>
                      <p className="text-[10px] text-navy-400">Reference range applied</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[12.5px] font-bold text-navy-900">{row.value}</p>
                      <span className={cn('text-[9.5px] font-bold uppercase tracking-wider', row.tone === 'amber' ? 'text-amber-600' : 'text-emerald-600')}>
                        {row.flag}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3.5">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                    <FileCheck2 className="h-3.5 w-3.5" /> Official laboratory report
                  </p>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-navy-600">
                    The signed laboratory document and structured results are stored privately and available to download
                    from your patient portal once published.
                  </p>
                </div>
                <p className="text-center text-[9.5px] font-medium text-navy-300">
                  Not a substitute for professional medical advice.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 border-t border-navy-100 bg-surface py-20">
        <div className="container grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <motion.div {...fadeUp}>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-600">FAQ</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-navy-950 sm:text-4xl">
              Questions, answered
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-navy-500">
              Still unsure about something? Reach the laboratory support team at{' '}
              <a href="mailto:support@skylab.health" className="font-semibold text-brand-700 underline decoration-brand-200 underline-offset-2">
                support@skylab.health
              </a>
              .
            </p>
            <div id="privacy" className="mt-8 scroll-mt-24 rounded-2xl border border-navy-100 bg-canvas p-5">
              <p className="flex items-center gap-2 text-[12px] font-bold text-navy-900">
                <LockKeyhole className="h-4 w-4 text-brand-600" /> Privacy & security
              </p>
              <p className="mt-2 text-[12px] leading-relaxed text-navy-500">
                SkyLab is a demonstration platform. All records shown are synthetic. In a production deployment, health
                data would be processed under applicable law and a signed data-processing agreement.
              </p>
            </div>
          </motion.div>

          <FaqList />
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-ink-950 py-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_20%_0%,rgba(32,177,173,0.28),transparent_60%),radial-gradient(50%_100%_at_90%_100%,rgba(99,102,241,0.25),transparent_60%)]" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-[0.07]" />
        <div className="container relative flex flex-col items-center gap-6 text-center">
          <h2 className="max-w-2xl text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
            Ready to take the next step for your health?
          </h2>
          <p className="max-w-xl text-[15px] leading-relaxed text-white/60">
            Create an account, choose your tests and book a home collection window in minutes.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/booking" className={navButtonClass('secondary', 'h-12 rounded-xl px-6 text-[15px]')}>
              Book a home collection <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/tests" className={navButtonClass('outline', 'h-12 rounded-xl border-white/20 bg-white/5 px-6 text-[15px] text-white hover:border-white/40 hover:bg-white/10')}>
              Browse tests
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function FaqList() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <motion.div {...fadeUp} className="divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-surface">
      {faqs.map((faq, index) => {
        const isOpen = open === index;
        return (
          <div key={faq.question}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : index)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-navy-50/50"
              aria-expanded={isOpen}
            >
              <span className="text-[13.5px] font-semibold text-navy-900">{faq.question}</span>
              <ChevronDown className={cn('h-4 w-4 shrink-0 text-navy-400 transition-transform', isOpen && 'rotate-180')} />
            </button>
            <div
              className={cn(
                'grid transition-all duration-200 ease-out',
                isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
              )}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-4 text-[12.5px] leading-relaxed text-navy-500">{faq.answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </motion.div>
  );
}
