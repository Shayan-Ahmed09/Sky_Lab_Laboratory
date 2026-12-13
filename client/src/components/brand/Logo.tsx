import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative flex items-center justify-center rounded-[11px] bg-navy-950 text-brand-300 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[62%] w-[62%]">
        <defs>
          <linearGradient id="skylab-mark" x1="4" y1="3" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop stopColor="#3dcbc4" />
            <stop offset="1" stopColor="#818cf8" />
          </linearGradient>
        </defs>
        <path
          d="M9.2 3.5h5.6v3.7l3.4 7.6a4.1 4.1 0 0 1-3.7 5.7H9.5a4.1 4.1 0 0 1-3.7-5.7l3.4-7.6V3.5Z"
          stroke="url(#skylab-mark)"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M8.3 13.2h7.4" stroke="url(#skylab-mark)" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="10.6" cy="15.9" r="1" fill="#3dcbc4" />
        <circle cx="13.6" cy="17" r="0.8" fill="#818cf8" />
        <path d="M10.8 5.6h2.4" stroke="url(#skylab-mark)" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Logo({
  className,
  compact = false,
  inverted = false,
}: {
  className?: string;
  compact?: boolean;
  inverted?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="h-9 w-9" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-display text-[19px] font-extrabold tracking-tight', inverted ? 'text-white' : 'text-navy-950')}>
            SkyLab
          </span>
          <span className={cn('mt-1 text-[9.5px] font-semibold uppercase tracking-[0.2em]', inverted ? 'text-white/45' : 'text-navy-400')}>
            Diagnostics
          </span>
        </span>
      )}
    </span>
  );
}
