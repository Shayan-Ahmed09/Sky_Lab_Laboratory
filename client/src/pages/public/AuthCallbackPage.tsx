import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react';
import { consumeNext, useAuth } from '@/contexts/AuthContext';
import { Logo } from '@/components/brand/Logo';
import { navButtonClass } from '@/components/ui/button-styles';

export default function AuthCallbackPage() {
  const { status, user, configError } = useAuth();
  const navigate = useNavigate();
  const [slow, setSlow] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated' || !user) return;
    const next = consumeNext(user.role === 'admin' ? '/admin' : '/dashboard');
    navigate(next, { replace: true });
  }, [status, user, navigate]);

  useEffect(() => {
    const slowTimer = window.setTimeout(() => setSlow(true), 4000);
    const failTimer = window.setTimeout(() => {
      if (status !== 'authenticated') setTimedOut(true);
    }, 15000);
    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(failTimer);
    };
  }, [status]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 px-4">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_60%_at_50%_20%,rgba(32,177,173,0.22),transparent_65%)]" />
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center backdrop-blur-xl">
        <div className="mb-6 flex justify-center">
          <Logo inverted />
        </div>

        {timedOut ? (
          <>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold text-white">Sign-in could not be completed</h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/50">
              {configError ?? 'The authentication redirect did not return a valid session. Please try signing in again.'}
            </p>
            <Link to="/login" className={navButtonClass('secondary', 'mt-6 w-full')}>
              Return to sign in
            </Link>
          </>
        ) : (
          <>
            <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-300">
              {status === 'authenticated' ? <ShieldCheck className="h-6 w-6" /> : <Loader2 className="h-6 w-6 animate-spin" />}
            </span>
            <h1 className="text-lg font-semibold text-white">
              {status === 'authenticated' ? 'Signed in securely' : 'Completing secure sign-in…'}
            </h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/50">
              {slow
                ? 'This is taking a little longer than usual. Verifying your session with the SkyLab API.'
                : 'Verifying your session and loading your patient profile.'}
            </p>
            <div className="mx-auto mt-6 h-1 w-40 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-1/2 animate-shimmer rounded-full bg-gradient-to-r from-brand-400 to-indigo-400" />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
