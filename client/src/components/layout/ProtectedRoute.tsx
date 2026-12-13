import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldX, WifiOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { PageLoader } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { Link } from 'react-router-dom';
import { navButtonClass } from '@/components/ui/button-styles';

function AuthGate({ children }: { children: React.ReactNode }) {
  const { status, configError } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9fc]">
        <PageLoader label="Preparing your secure session…" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9fc] px-4">
        <div className="surface max-w-md px-6 py-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-navy-900">SkyLab is unavailable</h1>
          <p className="mt-2 text-sm text-navy-500">
            {configError ?? 'The SkyLab server could not be reached. Start the API and refresh the page.'}
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            Retry connection
          </Button>
        </div>
      </div>
    );
  }

  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return <>{children}</>;
}

export function RequireAuth() {
  return (
    <AuthGate>
      <Outlet />
    </AuthGate>
  );
}

export function RequirePatient() {
  const { user } = useAuth();
  if (user?.role === 'admin') return <Navigate to="/admin" replace />;
  return (
    <AuthGate>
      <Outlet />
    </AuthGate>
  );
}

export function RequireAdmin() {
  const { user } = useAuth();
  if (user && user.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9fc] px-4">
        <div className="surface max-w-md px-6 py-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
            <ShieldX className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-navy-900">Administrator access required</h1>
          <p className="mt-2 text-sm text-navy-500">
            This area is restricted to SkyLab laboratory staff. If you believe you should have access, contact the
            administrator.
          </p>
          <Link to="/dashboard" className={navButtonClass('outline', 'mt-6')}>
            Back to my dashboard
          </Link>
        </div>
      </div>
    );
  }
  return (
    <AuthGate>
      <Outlet />
    </AuthGate>
  );
}
