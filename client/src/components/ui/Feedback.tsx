import { AlertTriangle, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 text-sm text-navy-400', className)} role="status" aria-live="polite">
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-500" aria-hidden />
      {label && <span>{label}</span>}
    </div>
  );
}

/** Visible loading line with spinner + helpful text, announced to assistive tech. */
export function LoadingMessage({
  label = 'Loading…',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn('flex items-center gap-2 text-[12px] font-medium text-navy-500', className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-500" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[52vh] flex-col items-center justify-center gap-3"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative flex h-12 w-12 items-center justify-center">
        <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-300/50" />
        <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-ink-900 text-brand-300">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        </span>
      </div>
      <p className="text-sm font-medium text-navy-400">{label}</p>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4 w-full', className)} />;
}

function LoadingHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-navy-100 px-4 py-3 text-[12px] font-medium text-navy-500">
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-500" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

/** Skeleton rows that mirror the layout of data tables while they load. */
export function SkeletonTable({
  rows = 6,
  columns = 6,
  className,
  label = 'Loading data…',
}: {
  rows?: number;
  columns?: number;
  className?: string;
  label?: string;
}) {
  const template = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <LoadingHeader label={label} />
      <div className={cn('space-y-3 p-4', className)} aria-hidden>
        <div className="grid gap-3 rounded-lg bg-navy-50/70 px-3 py-2.5" style={template}>
          {Array.from({ length: columns }).map((_, index) => (
            <Skeleton key={index} className="h-2.5 w-2/3" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={rowIndex} className="grid items-center gap-3 px-3 py-1" style={template}>
            {Array.from({ length: columns }).map((__, columnIndex) => (
              <Skeleton
                key={columnIndex}
                className={cn(
                  'h-3.5',
                  columnIndex === 0 ? 'w-4/5' : columnIndex === columns - 1 ? 'ml-auto w-1/2' : 'w-3/5',
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Stack of rounded skeleton rows for list screens, with a visible loading label. */
export function SkeletonList({
  count = 4,
  itemClassName = 'h-16',
  className,
  label = 'Loading…',
}: {
  count?: number;
  itemClassName?: string;
  className?: string;
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <LoadingHeader label={label} />
      <div className={cn('space-y-2 p-4', className)} aria-hidden>
        {Array.from({ length: count }).map((_, index) => (
          <Skeleton key={index} className={cn('w-full rounded-xl', itemClassName)} />
        ))}
      </div>
    </div>
  );
}

/** Responsive grid of skeleton cards for card-based listings, with a visible loading label. */
export function SkeletonGrid({
  count = 6,
  itemClassName = 'h-44',
  gridClassName = 'grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3',
  label = 'Loading…',
}: {
  count?: number;
  itemClassName?: string;
  gridClassName?: string;
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <LoadingHeader label={label} />
      <div className={gridClassName} aria-hidden>
        {Array.from({ length: count }).map((_, index) => (
          <Skeleton key={index} className={cn('w-full rounded-xl', itemClassName)} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('surface space-y-3 p-5', className)} aria-hidden>
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}

export function SectionLoader({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center py-10', className)} role="status" aria-live="polite" aria-busy="true">
      <Spinner label={label} />
    </div>
  );
}

export function InlineLoader({ label = 'Working…' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-navy-400" role="status" aria-live="polite">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {label}
    </span>
  );
}

export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  label?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between text-[10.5px] font-medium text-navy-500">
        <span>{label ?? 'Uploading…'}</span>
        <span>{clamped}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-navy-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-400 transition-[width] duration-200"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-300 ring-1 ring-navy-100">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-navy-400">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="surface flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
        <AlertTriangle className="h-6 w-6" aria-hidden />
      </div>
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-navy-500">{message}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-5" onClick={onRetry} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function OfflineBanner() {
  return (
    <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
      <WifiOff className="h-3.5 w-3.5" aria-hidden />
      The SkyLab API is unreachable. Check that the server is running, then refresh.
    </div>
  );
}
