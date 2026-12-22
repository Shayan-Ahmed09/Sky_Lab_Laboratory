import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Logo } from '@/components/brand/Logo';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn, initials } from '@/lib/utils';

const groups = [
  {
    label: 'Operations',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
      { to: '/admin/payments', label: 'Payments', icon: Wallet },
      { to: '/admin/reports', label: 'Reports', icon: FileText },
      { to: '/admin/patients', label: 'Patients', icon: Users },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/admin/tests', label: 'Tests & categories', icon: FlaskConical },
      { to: '/admin/slots', label: 'Collection schedule', icon: CalendarDays },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/admin/audit', label: 'Audit log', icon: History },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
];

function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">{group.label}</p>
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition',
                    isActive
                      ? 'bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]'
                      : 'text-white/55 hover:bg-white/[0.05] hover:text-white/90',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon className={cn('h-[17px] w-[17px]', isActive ? 'text-brand-300' : 'text-white/35')} />
                    {item.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function AdminIdentity() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
      <Link
        to="/"
        className="flex items-center justify-between rounded-lg px-3 py-2 text-[12px] font-medium text-white/45 transition hover:bg-white/[0.05] hover:text-white/80"
      >
        View public site <ArrowUpRight className="h-3.5 w-3.5" />
      </Link>
      <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] p-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-indigo-500 text-[11px] font-bold text-white">
          {initials(user?.fullName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold text-white/90">{user?.fullName}</p>
          <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-brand-300/80">
            <Activity className="h-2.5 w-2.5" /> Administrator
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut().then(() => navigate('/'))}
          className="rounded-md p-1.5 text-white/30 transition hover:bg-white/10 hover:text-rose-300"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[256px] flex-col bg-ink-950 px-3.5 py-5 lg:flex">
        <Link to="/admin" className="mb-6 px-1.5" aria-label="SkyLab administration">
          <Logo inverted />
        </Link>
        <AdminNav />
        <AdminIdentity />
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-ink-950/50 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-ink-950 px-3.5 py-5 lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            >
              <div className="mb-6 flex items-center justify-between px-1.5">
                <Logo inverted />
                <button type="button" onClick={() => setDrawerOpen(false)} className="rounded-lg p-1.5 text-white/40 hover:bg-white/10" aria-label="Close menu">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <AdminNav onNavigate={() => setDrawerOpen(false)} />
              <AdminIdentity />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-[256px]">
        <header className="sticky top-0 z-20 border-b border-navy-100/80 bg-surface/80 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-lg p-2 text-navy-600 transition hover:bg-navy-100 lg:hidden"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-1.5 text-xs font-medium text-navy-400">
                <SlidersHorizontal className="h-3.5 w-3.5 text-brand-500" />
                <span className="hidden sm:inline">Laboratory administration</span>
                <span className="sm:hidden">Admin</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <NotificationBell />
              <Link to="/admin/bookings?status=pending_review" className="hidden rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 sm:block">
                Review queue
              </Link>
            </div>
          </div>
        </header>

        <main key={location.pathname} className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
