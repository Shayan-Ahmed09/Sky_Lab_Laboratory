import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';

export function PublicFooter() {
  return (
    <footer className="border-t border-navy-100 bg-surface">
      <div className="container grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-navy-400">
            A diagnostic laboratory platform for booking tests, scheduling home sample collection and receiving
            securely published laboratory reports.
          </p>
          <div className="mt-5 flex flex-col gap-2 text-sm text-navy-500">
            <span className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-brand-500" /> Karachi, Pakistan
            </span>
            <span className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 text-brand-500" /> +92 21 111 758 522
            </span>
            <span className="flex items-center gap-2">
              <Mail className="h-3.5 w-3.5 text-brand-500" /> support@skylab.health
            </span>
          </div>
        </div>

        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-navy-400">Platform</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-navy-600">
            <li><Link to="/tests" className="transition hover:text-brand-600">Test catalogue</Link></li>
            <li><Link to="/booking" className="transition hover:text-brand-600">Book a home visit</Link></li>
            <li><Link to="/login" className="transition hover:text-brand-600">Patient sign in</Link></li>
            <li><Link to="/#how-it-works" className="transition hover:text-brand-600">How it works</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-navy-400">Company</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-navy-600">
            <li><Link to="/#why-skylab" className="transition hover:text-brand-600">Why SkyLab</Link></li>
            <li><Link to="/#faq" className="transition hover:text-brand-600">FAQ</Link></li>
            <li><Link to="/#privacy" className="transition hover:text-brand-600">Privacy &amp; security</Link></li>
            <li><a href="mailto:support@skylab.health" className="transition hover:text-brand-600">Contact support</a></li>
          </ul>
        </div>

        <div className="rounded-2xl border border-navy-100 bg-navy-50/60 p-5">
          <h3 className="font-display text-base font-bold text-navy-900">This is an academic project</h3>
          <p className="mt-2 text-xs leading-relaxed text-navy-500">
            SkyLab was built as a final-year project and uses synthetic demonstration data. It is not a real medical
            service and must not be used for actual diagnosis or treatment decisions.
          </p>
          <p className="mt-3 text-[11px] font-semibold text-navy-400">© {new Date().getFullYear()} SkyLab. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
