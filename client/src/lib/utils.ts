import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO, isValid } from 'date-fns';
import type { BookingStatus, PaymentStatus } from '@/types';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

function toDate(value?: string | null): Date | null {
  if (!value) return null;
  try {
    // Date-only strings are treated as local calendar dates, not UTC instants.
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, month, day] = value.split('-').map(Number);
      const date = new Date(year!, month! - 1, day!);
      return isValid(date) ? date : null;
    }
    const parsed = parseISO(value);
    return isValid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function formatDate(value?: string | null, pattern = 'd MMM yyyy'): string {
  const date = toDate(value);
  return date ? format(date, pattern) : '—';
}

export function formatDateTime(value?: string | null): string {
  const date = toDate(value);
  return date ? format(date, 'd MMM yyyy · h:mm a') : '—';
}

export function formatLongDate(value?: string | null): string {
  return formatDate(value, 'EEEE, d MMMM yyyy');
}

export function formatTime(value?: string | null): string {
  if (!value) return '—';
  const [hourRaw, minuteRaw] = value.split(':');
  const hour = Number(hourRaw);
  if (Number.isNaN(hour)) return value;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const normalized = hour % 12 === 0 ? 12 : hour % 12;
  return `${normalized}:${(minuteRaw ?? '00').slice(0, 2)} ${suffix}`;
}

export function formatWindow(start?: string | null, end?: string | null): string {
  if (!start || !end) return '—';
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function formatCurrency(value?: number | null): string {
  if (value === null || value === undefined) return 'Price on request';
  return `Rs ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(value)}`;
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function initials(name?: string | null): string {
  if (!name) return 'SL';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function firstName(name?: string | null): string {
  return name?.trim().split(/\s+/)[0] ?? 'there';
}

export function ageFromDob(dob?: string | null): number | null {
  const date = toDate(dob);
  if (!date) return null;
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const month = now.getMonth() - date.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < date.getDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

export function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

type Tone = {
  badge: string;
  dot: string;
  label: string;
  description: string;
};

export const BOOKING_STATUS_META: Record<BookingStatus, Tone> = {
  pending_review: {
    label: 'Pending review',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
    description: 'The laboratory is reviewing your request.',
  },
  approved: {
    label: 'Approved',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
    description: 'Your home collection has been approved.',
  },
  collector_assigned: {
    label: 'Collector assigned',
    badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    dot: 'bg-indigo-500',
    description: 'A sample collector has been assigned to your visit.',
  },
  sample_collected: {
    label: 'Sample collected',
    badge: 'bg-violet-50 text-violet-700 ring-violet-200',
    dot: 'bg-violet-500',
    description: 'Your sample has been collected.',
  },
  received_at_lab: {
    label: 'Received at lab',
    badge: 'bg-cyan-50 text-cyan-700 ring-cyan-200',
    dot: 'bg-cyan-500',
    description: 'The laboratory has received your sample.',
  },
  processing: {
    label: 'Processing',
    badge: 'bg-brand-50 text-brand-700 ring-brand-200',
    dot: 'bg-brand-500',
    description: 'Your tests are being processed.',
  },
  report_ready: {
    label: 'Report ready',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
    description: 'Your report has been securely published.',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
    description: 'This booking is complete.',
  },
  rejected: {
    label: 'Declined',
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
    description: 'The laboratory could not accept this request.',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-navy-100 text-navy-600 ring-navy-200',
    dot: 'bg-navy-400',
    description: 'This booking has been cancelled.',
  },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, Tone> = {
  unpaid: {
    label: 'Unpaid',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
    description: 'No payment has been confirmed for this booking yet.',
  },
  initiated: {
    label: 'Payment initiated',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
    description: 'A secure gateway payment has been started.',
  },
  pending_verification: {
    label: 'Awaiting verification',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
    description: 'Your transfer details were submitted and are awaiting laboratory verification.',
  },
  paid: {
    label: 'Paid',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
    description: 'The payment was verified by the laboratory or confirmed by the provider.',
  },
  failed: {
    label: 'Payment failed',
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
    description: 'The payment did not complete. You can try again.',
  },
  rejected: {
    label: 'Rejected',
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    dot: 'bg-rose-500',
    description: 'The submitted payment evidence could not be verified.',
  },
  refund_pending: {
    label: 'Refund pending',
    badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    dot: 'bg-indigo-500',
    description: 'A refund has been requested but is not yet confirmed.',
  },
  refunded: {
    label: 'Refunded',
    badge: 'bg-cyan-50 text-cyan-700 ring-cyan-200',
    dot: 'bg-cyan-500',
    description: 'The refund was recorded with a confirmation reference.',
  },
};

export const REPORT_STATUS_META: Record<string, Tone> = {  uploaded: {
    label: 'Uploaded',
    badge: 'bg-navy-100 text-navy-600 ring-navy-200',
    dot: 'bg-navy-400',
    description: 'The report file has been uploaded.',
  },
  processing_review: {
    label: 'Under review',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
    dot: 'bg-sky-500',
    description: 'The laboratory is reviewing result values.',
  },
  ai_review_pending: {
    label: 'AI draft pending',
    badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    dot: 'bg-indigo-500',
    description: 'An AI-assisted draft is awaiting administrator review.',
  },
  awaiting_admin_publication: {
    label: 'Awaiting publication',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
    description: 'Approved and ready for the administrator to publish.',
  },
  published: {
    label: 'Published',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
    description: 'Published securely to the patient.',
  },
  superseded: {
    label: 'Superseded',
    badge: 'bg-navy-100 text-navy-500 ring-navy-200',
    dot: 'bg-navy-300',
    description: 'A newer report version replaced this one.',
  },
};

export const TIMELINE_STEPS: BookingStatus[] = [
  'pending_review',
  'approved',
  'collector_assigned',
  'sample_collected',
  'received_at_lab',
  'processing',
  'report_ready',
  'completed',
];

export function bookingStepIndex(status: BookingStatus): number {
  return TIMELINE_STEPS.indexOf(status);
}

export function bookingTone(status: BookingStatus): Tone {
  return BOOKING_STATUS_META[status] ?? BOOKING_STATUS_META.pending_review;
}

export function reportTone(status: string): Tone {
  return REPORT_STATUS_META[status] ?? REPORT_STATUS_META.uploaded;
}

export function paymentTone(status: string): Tone {
  return (
    PAYMENT_STATUS_META[status as PaymentStatus] ?? {
      label: titleCase(status),
      badge: 'bg-navy-100 text-navy-600 ring-navy-200',
      dot: 'bg-navy-400',
      description: 'Payment status updated.',
    }
  );
}

export function isTerminalStatus(status: BookingStatus): boolean {
  return ['completed', 'cancelled', 'rejected'].includes(status);
}

export function humanizeAction(action: string): string {
  return titleCase(action.replace(/\./g, ' '));
}

export function truncate(value: string, length = 80): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

export function safeNextPath(value: string | null, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
}
