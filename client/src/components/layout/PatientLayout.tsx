import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  TrendingUp,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Logo } from '@/components/brand/Logo';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn, firstName, initials } from '@/lib/utils';
import { navButtonClass } from '@/components/ui/button-styles';

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/bookings', label: 'My bookings', icon: CalendarDays },
  { to: '/dashboard/payments', label: 'Payments', icon: Wallet },
  { to: '/dashboard/reports', label: 'My reports', icon: FileText },
  { to: '/dashboard/insights', label: 'Health insights', icon: TrendingUp },
  { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { to: '/dashboard/profile', label: 'Profile & security', icon: UserRound },
];

function PatientNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) => cn('sidebar-link', isActive && 'sidebar-link-active')}
        >
          {({ isActive }) => (
            <>
              <item.icon className={cn('h-[18px] w-[18px]', isActive ? 'text-brand-600' : 'text-navy-400')} />
              <span className="flex-1">{item.label}</span>
              {isActive && <ChevronRight className="h-3.5 w-3.5 text-brand-400" />}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function SidebarFooter() {
  const { user, signOut, config } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-brand-100 bg-gradient-to-br from-brand-50 to-surface p-3.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Need a new test?</p>
        <p className="mt-1 text-xs leading-relaxed text-navy-500">Book a home sample collection in a few guided steps.</p>
        <Link to="/booking" className={navButtonClass('secondary', 'mt-3 h-9 w-full rounded-lg text-xs')}>
          <CalendarPlus className="h-3.5 w-3.5" /> New booking
        </Link>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-navy-100 bg-surface p-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-indigo-500 text-xs font-bold text-white">
          {initials(user?.fullName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-navy-900">{user?.fullName}</p>
          <p className="truncate text-[11px] text-navy-400">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void signOut().then(() => navigate('/'))}
          className="rounded-lg p-1.5 text-navy-300 transition hover:bg-rose-50 hover:text-rose-600"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
      {config?.demoMode && (
        <p className="px-1 text-center text-[10px] font-medium text-navy-300">
          Demonstration environment · synthetic data
        </p>
      )}
    </div>
  );
}

export function PatientLayout() {
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-navy-100 bg-surface px-4 py-5 lg:flex">
        <Link to="/" className="mb-7 px-1" aria-label="SkyLab home">
          <Logo />
        </Link>
        <PatientNav />
        <div className="mt-4">
          <SidebarFooter />
        </div>
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-ink-950/40 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-[286px] flex-col border-r border-navy-100 bg-surface px-4 py-5 lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            >
              <div className="mb-6 flex items-center justify-between px-1">
                <Logo />
                <button type="button" onClick={() => setDrawerOpen(false)} className="rounded-lg p-1.5 text-navy-400 hover:bg-navy-100" aria-label="Close menu">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <PatientNav onNavigate={() => setDrawerOpen(false)} />
              <div className="mt-4">
                <SidebarFooter />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-[264px]">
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
              <div className="hidden items-center gap-1.5 text-xs font-medium text-navy-400 sm:flex">
                <FlaskConical className="h-3.5 w-3.5 text-brand-500" />
                <span>Patient portal</span>
              </div>
              <p className="text-sm font-semibold text-navy-900 sm:hidden">SkyLab</p>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/tests" className="hidden rounded-lg px-3 py-2 text-xs font-semibold text-navy-500 transition hover:bg-navy-100 hover:text-navy-900 sm:block">
                Test catalogue <ArrowUpRight className="ml-0.5 inline h-3 w-3" />
              </Link>
              <ThemeToggle />
              <NotificationBell />
              <Link to="/booking" className={navButtonClass('primary', 'hidden h-9 rounded-lg px-3 text-xs sm:inline-flex')}>
                <CalendarPlus className="h-3.5 w-3.5" /> New booking
              </Link>
            </div>
          </div>
        </header>

        <main key={location.pathname} className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
