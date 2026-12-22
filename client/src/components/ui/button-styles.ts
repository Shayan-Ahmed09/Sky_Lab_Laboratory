import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'subtle';

const variants: Record<Variant, string> = {
  primary:
    'bg-ink-900 text-white shadow-[0_10px_24px_-12px_rgba(7,20,38,0.6)] hover:bg-ink-800 active:bg-ink-950 dark:bg-brand-400 dark:text-ink-950 dark:shadow-[0_10px_24px_-12px_rgba(32,177,173,0.55)] dark:hover:bg-brand-300 dark:active:bg-brand-500',
  secondary:
    'bg-brand-500 text-white shadow-[0_10px_24px_-12px_rgba(32,177,173,0.65)] hover:bg-brand-600 active:bg-brand-700',
  outline:
    'border border-navy-200 bg-surface text-navy-800 shadow-sm hover:border-navy-300 hover:bg-navy-50',
  ghost: 'text-navy-600 hover:bg-navy-100/70 hover:text-navy-900',
  subtle: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
  danger: 'bg-rose-600 text-white shadow-[0_10px_24px_-12px_rgba(225,29,72,0.6)] hover:bg-rose-700',
};

export function navButtonClass(variant: Variant = 'primary', extra?: string): string {
  return cn(
    'inline-flex h-10 select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 focus-visible:ring-offset-2',
    variants[variant],
    extra,
  );
}
