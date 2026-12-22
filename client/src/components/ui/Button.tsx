import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'subtle';
type Size = 'sm' | 'md' | 'lg' | 'icon';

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

const sizes: Record<Size, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2.5 rounded-xl px-6 text-[15px]',
  icon: 'h-9 w-9 rounded-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Optional status label shown while the action is in flight (e.g. "Signing in…"). */
  loadingText?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', loading, loadingText, leftIcon, rightIcon, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55',
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : leftIcon}
      {loading && loadingText ? loadingText : children}
      {!loading && rightIcon}
    </button>
  );
});
