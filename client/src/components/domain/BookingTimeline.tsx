import { Check, X } from 'lucide-react';
import { cn, TIMELINE_STEPS, BOOKING_STATUS_META, bookingStepIndex } from '@/lib/utils';
import type { BookingStatus } from '@/types';

const shortLabels: Record<BookingStatus, string> = {
  pending_review: 'Requested',
  approved: 'Approved',
  collector_assigned: 'Collector',
  sample_collected: 'Collected',
  received_at_lab: 'At lab',
  processing: 'Processing',
  report_ready: 'Report ready',
  completed: 'Completed',
  rejected: 'Declined',
  cancelled: 'Cancelled',
};

export function BookingTimeline({ status, compact = false }: { status: BookingStatus; compact?: boolean }) {
  const closed = status === 'cancelled' || status === 'rejected';
  const currentIndex = bookingStepIndex(status);

  if (closed) {
    const meta = BOOKING_STATUS_META[status];
    return (
      <div className={cn('flex items-center gap-2.5 rounded-xl border px-4 py-3', status === 'cancelled' ? 'border-navy-200 bg-navy-50' : 'border-rose-200 bg-rose-50')}>
        <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', status === 'cancelled' ? 'bg-navy-200 text-navy-600' : 'bg-rose-100 text-rose-600')}>
          <X className="h-4 w-4" />
        </span>
        <div>
          <p className={cn('text-[12px] font-semibold', status === 'cancelled' ? 'text-navy-700' : 'text-rose-800')}>{meta.label}</p>
          <p className={cn('text-[10.5px]', status === 'cancelled' ? 'text-navy-400' : 'text-rose-600/80')}>{meta.description}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-start justify-between gap-1">
        {TIMELINE_STEPS.map((step, index) => {
          const done = index < currentIndex || status === 'completed';
          const current = index === currentIndex && status !== 'completed';
          return (
            <div key={step} className="relative flex flex-1 flex-col items-center">
              {index > 0 && (
                <span
                  className={cn(
                    'absolute right-1/2 top-[11px] h-[2px] w-full',
                    done || current ? 'bg-brand-400' : 'bg-navy-100',
                  )}
                />
              )}
              <span
                className={cn(
                  'relative z-10 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 text-[9px] font-bold transition',
                  done && 'border-brand-500 bg-brand-500 text-white',
                  current && 'border-brand-500 bg-surface text-brand-600 ring-4 ring-brand-100',
                  !done && !current && 'border-navy-200 bg-surface text-navy-300',
                )}
              >
                {done ? <Check className="h-3 w-3" /> : index + 1}
              </span>
              {!compact && (
                <span
                  className={cn(
                    'mt-1.5 text-center text-[9px] font-semibold leading-tight',
                    done || current ? 'text-navy-700' : 'text-navy-300',
                  )}
                >
                  {shortLabels[step]}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
