import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FlaskConical,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Logo, LogoMark } from '@/components/brand/Logo';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { LoadingMessage, SectionLoader } from '@/components/ui/Feedback';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { safeNextPath } from '@/lib/utils';

const demoAccounts = [
  { email: 'shayan@example.com', name: 'Shayan Khan', role: 'Patient · active booking' },
  { email: 'ahmed@example.com', name: 'Ahmed Raza', role: 'Patient · published reports' },
  { email: 'ayesha@example.com', name: 'Ayesha Siddiqui', role: 'Patient · new user' },
  { email: 'admin@skylab.local', name: 'Dr. Hamza Malik', role: 'Laboratory administrator' },
];

export default function LoginPage() {
  const { status, user, config, signInDev, signInWithGoogle, signInWithPassword, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nextParam = new URLSearchParams(location.search).get('next');
  const next = safeNextPath(nextParam, '/dashboard');

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destination = user?.role === 'admin' && !nextParam ? '/admin' : next;

  useEffect(() => {
    if (status === 'authenticated') navigate(destination, { replace: true });
  }, [status, destination, navigate]);

  if (status === 'authenticated') return <Navigate to={destination} replace />;

  const submitDev = async (value?: { email: string; name?: string }) => {
    const targetEmail = (value?.email ?? email).trim();
    if (!targetEmail.includes('@')) {
      setError('Enter the email address associated with your SkyLab account.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const signedIn = await signInDev(targetEmail, value?.name ?? fullName);
      navigate(signedIn.role === 'admin' && !nextParam ? '/admin' : next, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const submitPassword = async () => {
    const targetEmail = email.trim();
    if (!targetEmail.includes('@')) {
      setError('Enter the email address associated with your SkyLab account.');
      return;
    }
    if (!password) {
      setError('Enter your password to continue.');
      return;
    }
    if (!config) {
      setError('SkyLab is still connecting. Please try again in a moment.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signInWithPassword(targetEmail, password, next);
    } catch (caught) {
      const message =
        caught instanceof Error && /invalid login credentials|invalid_grant/i.test(caught.message)
          ? 'That email and password combination is not recognised.'
          : caught instanceof Error
            ? caught.message
            : 'Sign-in failed. Please try again.';
      setError(message);
      setLoading(false);
    }
  };

  const submitSignUp = async () => {
    const targetEmail = email.trim();
    const name = fullName.trim();
    if (name.length < 2) {
      setError('Enter your full name so it can appear on your reports.');
      return;
    }
    if (!targetEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Use a password with at least 6 characters.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signUp(targetEmail, password, name);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create your account. Please try again.');
      setLoading(false);
    }
  };

  const google = async () => {
    setError(null);
    setLoading(true);
    setGoogleLoading(true);
    try {
      await signInWithGoogle(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in could not be started.');
      setLoading(false);
      setGoogleLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="relative hidden w-[46%] overflow-hidden bg-ink-950 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_15%_10%,rgba(32,177,173,0.3),transparent_60%),radial-gradient(50%_70%_at_90%_90%,rgba(99,102,241,0.28),transparent_60%)]" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-[0.08]" />
        <div className="relative flex flex-1 flex-col justify-center px-12 py-14 xl:px-16">
          <Link to="/" className="absolute left-12 top-10 xl:left-16">
            <Logo inverted />
          </Link>

          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-200">
              <Sparkles className="h-3 w-3" /> Secure patient portal
            </span>
            <h1 className="mt-5 max-w-md font-display text-[2.4rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-white xl:text-[2.8rem]">
              Your laboratory results, explained with care.
            </h1>
            <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-white/55">
              Track home collections, review structured results and download privately stored laboratory reports,
              reviewed and published by qualified laboratory staff.
            </p>
            <div className="mt-8 space-y-3">
              {[
                { icon: LockKeyhole, text: 'Private storage with short-lived signed links' },
                { icon: FileCheck2, text: 'Structured results entered manually by laboratory staff' },
                { icon: ShieldCheck, text: 'Every administrative action is audited' },
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-2.5 text-[12.5px] font-medium text-white/65">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.07] text-brand-300">
                    <item.icon className="h-3.5 w-3.5" />
                  </span>
                  {item.text}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
        <div className="relative border-t border-white/10 px-12 py-5 text-[10.5px] leading-relaxed text-white/30 xl:px-16">
          SkyLab is an academic final-year project. Demonstration records are synthetic and must not be used for
          medical decisions.
        </div>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:justify-end">
          <Link to="/" className="lg:hidden"><Logo /></Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-navy-400 transition hover:text-navy-700">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to home
            </Link>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-[420px]"
          >
            <div className="mb-7 lg:hidden">
              <LogoMark className="h-11 w-11" />
            </div>

            <h2 className="text-[1.7rem] font-extrabold tracking-[-0.03em] text-navy-950">Welcome to SkyLab</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-navy-500">
              {status === 'loading'
                ? 'Preparing secure sign-in…'
                : config?.authMode === 'supabase'
                  ? config.authProviders?.google
                    ? 'Sign in with your email and password, or continue with Google. New accounts are provisioned as patients.'
                    : 'Sign in with your email and password, or create a patient account in a few seconds.'
                  : 'Sign in to your patient or administrator account to continue.'}
            </p>

            {error && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] font-medium text-rose-700" role="alert">
                {error}
              </div>
            )}

            {status === 'loading' && !config ? (
              <div className="surface mt-7 px-5 py-7" role="status" aria-live="polite" aria-busy="true">
                <SectionLoader label="Preparing secure sign-in…" className="py-1" />
                <p className="mt-1 text-center text-[11.5px] leading-relaxed text-navy-400">
                  Connecting to SkyLab and loading the available sign-in options.
                </p>
              </div>
            ) : config?.authMode === 'supabase' || (status === 'loading' && config) ? (
              <div className="mt-7">
                {status === 'loading' && <LoadingMessage label="Checking your secure session…" className="mb-4" />}
                {mode === 'signup' && (
                  <div className="mb-4 rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-brand-800">
                    New patient accounts are created instantly and can book a home collection straight away.
                  </div>
                )}
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (mode === 'signup') void submitSignUp();
                    else void submitPassword();
                  }}
                >
                  {mode === 'signup' && (
                    <Input
                      label="Full name"
                      type="text"
                      autoComplete="name"
                      placeholder="As it should appear on your reports"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                    />
                  )}
                  <Input
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                  <Input
                    label="Password"
                    type="password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your account password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    loading={loading}
                    loadingText={mode === 'signup' ? 'Creating account…' : 'Signing in…'}
                    disabled={!config || googleLoading}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    {mode === 'signup' ? 'Create account' : 'Sign in'}
                  </Button>
                </form>

                <p className="mt-3 text-center text-[12px] text-navy-500">
                  {mode === 'signup' ? 'Already have an account?' : 'New to SkyLab?'}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'signup' ? 'signin' : 'signup');
                      setError(null);
                    }}
                    className="font-semibold text-brand-700 hover:text-brand-800"
                  >
                    {mode === 'signup' ? 'Sign in' : 'Create a patient account'}
                  </button>
                </p>

                {config?.authProviders?.google && (
                  <>
                    <div className="my-5 flex items-center gap-3">
                      <span className="h-px flex-1 bg-navy-100" />
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-300">or</span>
                      <span className="h-px flex-1 bg-navy-100" />
                    </div>

                    <button
                      type="button"
                      onClick={() => void google()}
                      disabled={loading}
                      aria-busy={googleLoading || undefined}
                      className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-navy-200 bg-surface text-[14px] font-semibold text-navy-800 shadow-sm transition hover:border-navy-300 hover:bg-navy-50 disabled:opacity-60"
                    >
                      {googleLoading ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin text-brand-500" aria-hidden />
                          Connecting to Google…
                        </>
                      ) : (
                        <>
                          <GoogleIcon />
                          {mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
                        </>
                      )}
                    </button>
                    {mode === 'signup' && (
                      <p className="mt-2 text-center text-[10.5px] leading-relaxed text-navy-400">
                        Your Google name and email create a patient account instantly — no password to remember.
                      </p>
                    )}
                  </>
                )}
                <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-navy-400">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
                  SkyLab never receives your password. Authentication is handled by Supabase Auth, and new
                  accounts are automatically assigned the patient role.
                </p>
              </div>
            ) : config?.authMode === 'dev' ? (
              <form
                className="mt-7 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitDev();
                }}
              >
                <Input
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <Input
                  label="Full name (optional)"
                  type="text"
                  autoComplete="name"
                  placeholder="Used only when creating a new profile"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                />
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={loading}
                  loadingText="Signing in…"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Continue securely
                </Button>
                <p className="flex items-start gap-2 rounded-xl border border-navy-100 bg-surface px-3.5 py-2.5 text-[11px] leading-relaxed text-navy-400">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
                  Local development mode: no password is required. This sign-in is always disabled in production. In
                  production, accounts authenticate with email & password or Google through Supabase.
                </p>
              </form>
            ) : (
              <div className="mt-7 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-[12.5px] leading-relaxed text-amber-800" role="alert">
                SkyLab could not load its sign-in configuration. The API may still be deploying — refresh this page in
                a moment.
              </div>
            )}

            {status !== 'loading' && config?.authMode === 'dev' && (
              <div className="mt-7">
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-navy-100" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-300">Demo accounts</span>
                  <span className="h-px flex-1 bg-navy-100" />
                </div>
                <div className="mt-3 grid gap-2">
                  {demoAccounts.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setEmail(account.email);
                        setFullName(account.name);
                        void submitDev({ email: account.email, name: account.name });
                      }}
                      className="group flex items-center gap-3 rounded-xl border border-navy-100 bg-surface px-3.5 py-2.5 text-left transition hover:border-brand-200 hover:bg-brand-50/40 disabled:opacity-60"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-400 transition group-hover:bg-brand-100 group-hover:text-brand-700">
                        {account.role.includes('administrator') ? <ShieldCheck className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-semibold text-navy-900">{account.name}</span>
                        <span className="block truncate text-[10.5px] text-navy-400">{account.role}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-navy-300 transition group-hover:text-brand-600" />
                    </button>
                  ))}
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-[10.5px] text-navy-300">
                  <Mail className="h-3 w-3" /> You can also sign in with any email to create a new patient profile.
                </p>
              </div>
            )}

            <div className="mt-8 flex items-center gap-2 border-t border-navy-100 pt-5 text-[11px] text-navy-400">
              <FlaskConical className="h-3.5 w-3.5 text-brand-500" />
              New patient?{' '}
              <Link to="/tests" className="font-semibold text-brand-700 hover:text-brand-800">
                Browse tests
              </Link>{' '}
              and sign in when you book.
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[10px] text-navy-300">
              <CheckCircle2 className="h-3 w-3" /> By continuing you agree to the demonstration terms and privacy notice.
            </p>
          </motion.div>
        </div>
      </main>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.29 9.14 5.38 12 5.38Z" />
    </svg>
  );
}