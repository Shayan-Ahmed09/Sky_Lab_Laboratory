import { Badge } from '@/components/ui/Badge';
import { bookingTone, paymentTone, reportTone } from '@/lib/utils';
import type { BookingStatus } from '@/types';

export function BookingStatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  const tone = bookingTone(status);
  return (
    <Badge tone={tone.badge} dot={tone.dot} className={className}>
      {tone.label}
    </Badge>
  );
}

export function ReportStatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = reportTone(status);
  return (
    <Badge tone={tone.badge} dot={tone.dot} className={className}>
      {tone.label}
    </Badge>
  );
}

export function PaymentStatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = paymentTone(status);
  return (
    <Badge tone={tone.badge} dot={tone.dot} className={className}>
      {tone.label}
    </Badge>
  );
}

export function FlagBadge({ flag }: { flag: string }) {
  if (flag === 'high') return <Badge tone="bg-amber-50 text-amber-700 ring-amber-200">High</Badge>;
  if (flag === 'low') return <Badge tone="bg-sky-50 text-sky-700 ring-sky-200">Low</Badge>;
  if (flag === 'normal') return <Badge tone="bg-emerald-50 text-emerald-700 ring-emerald-200">Normal</Badge>;
  return <Badge tone="bg-navy-100 text-navy-500 ring-navy-200">—</Badge>;
}
