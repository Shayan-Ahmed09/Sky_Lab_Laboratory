import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  CalendarPlus,
  ChevronDown,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Logo } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn, firstName, initials } from '@/lib/utils';
import { useNotificationsQuery } from '@/hooks/useNotifications';
import { navButtonClass } from '@/components/ui/button-styles';

const links = [
  { to: '/tests', label: 'Test catalogue' },
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#why-skylab', label: 'Why SkyLab' },
  { to: '/#faq', label: 'FAQ' },
];

export function PublicHeader() {
  const { user, status, signOut } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: notifications } = useNotificationsQuery();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [navigate]);

  const unread = notifications?.unread ?? 0;
  const dashboardPath = user?.role === 'admin' ? '/admin' : '/dashboard';

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-all duration-300',
        scrolled ? 'border-b border-navy-100/80 bg-surface/85 shadow-[0_4px_24px_-16px_rgba(7,20,38,0.4)] backdrop-blur-xl' : 'bg-transparent',
      )}
    >
      <div className="container flex h-[68px] items-center justify-between gap-4">
        <Link to="/" className="shrink-0" aria-label="SkyLab home">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((link) =>
            link.to.startsWith('/#') ? (
              <a
                key={link.to}
                href={link.to}
                className="rounded-lg px-3 py-2 text-sm font-medium text-navy-500 transition hover:bg-navy-100/60 hover:text-navy-900"
              >
                {link.label}
              </a>
            ) : (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition',
                    isActive ? 'bg-navy-100/70 text-navy-900' : 'text-navy-500 hover:bg-navy-100/60 hover:text-navy-900',
                  )
                }
              >
                {link.label}
              </NavLink>
            ),
          )}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle />
          {status === 'authenticated' && user ? (
            <>
              <Link to="/dashboard/notifications" className="relative rounded-lg p-2 text-navy-500 transition hover:bg-navy-100 hover:text-navy-900" aria-label="Notifications">
                <Bell className="h-[18px] w-[18px]" />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex items-center gap-2 rounded-full border border-navy-200 bg-surface py-1 pl-1 pr-2.5 text-sm font-semibold text-navy-800 shadow-sm transition hover:border-navy-300"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-indigo-500 text-[11px] font-bold text-white">
                    {initials(user.fullName)}
                  </span>
                  <span className="max-w-[8rem] truncate">{firstName(user.fullName)}</span>
                  <ChevronDown className={cn('h-3.5 w-3.5 text-navy-400 transition', menuOpen && 'rotate-180')} />
                </button>
                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 top-[calc(100%+8px)] w-60 overflow-hidden rounded-xl border border-navy-100 bg-surface p-1.5 shadow-lift"
                    >
                      <div className="px-3 py-2">
                        <p className="truncate text-sm font-semibold text-navy-900">{user.fullName}</p>
                        <p className="truncate text-xs text-navy-400">{user.email}</p>
                      </div>
                      <div className="my-1 h-px bg-navy-100" />
                      <MenuLink to={dashboardPath} icon={<LayoutDashboard className="h-4 w-4" />} label={user.role === 'admin' ? 'Admin dashboard' : 'My dashboard'} />
                      <MenuLink to="/dashboard" icon={<FlaskConical className="h-4 w-4" />} label="My reports" />
                      <MenuLink to="/booking" icon={<CalendarPlus className="h-4 w-4" />} label="New booking" />
                      <MenuLink to="/dashboard/profile" icon={<UserRound className="h-4 w-4" />} label="Profile" />
                      {user.role === 'admin' && (
                        <>
                          <div className="my-1 h-px bg-navy-100" />
                          <MenuLink to="/admin" icon={<ShieldCheck className="h-4 w-4" />} label="Administration" />
                        </>
                      )}
                      <div className="my-1 h-px bg-navy-100" />
                      <button
                        type="button"
                        onClick={() => void signOut().then(() => navigate('/'))}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" /> Sign out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-navy-700 transition hover:bg-navy-100">
                Sign in
              </Link>
              <Link to="/booking" className={navButtonClass('primary')}>
                Book a home visit <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 lg:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="rounded-lg p-2 text-navy-700 transition hover:bg-navy-100"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-navy-100 bg-surface/95 backdrop-blur-xl lg:hidden"
          >
            <div className="container flex flex-col gap-1 py-4">
              {links.map((link) =>
                link.to.startsWith('/#') ? (
                  <a key={link.to} href={link.to} className="rounded-lg px-3 py-2.5 text-sm font-medium text-navy-600 hover:bg-navy-50">
                    {link.label}
                  </a>
                ) : (
                  <NavLink key={link.to} to={link.to} className="rounded-lg px-3 py-2.5 text-sm font-medium text-navy-600 hover:bg-navy-50">
                    {link.label}
                  </NavLink>
                ),
              )}
              <div className="my-2 h-px bg-navy-100" />
              {status === 'authenticated' && user ? (
                <>
                  <Link to={dashboardPath} className={navButtonClass('primary', 'w-full')}>
                    {user.role === 'admin' ? 'Admin dashboard' : 'My dashboard'}
                  </Link>
                  <Link to="/booking" className={navButtonClass('outline', 'mt-2 w-full')}>
                    New booking
                  </Link>
                  <button
                    type="button"
                    onClick={() => void signOut().then(() => navigate('/'))}
                    className="mt-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className={navButtonClass('outline', 'w-full')}>
                    Sign in
                  </Link>
                  <Link to="/booking" className={navButtonClass('primary', 'mt-2 w-full')}>
                    Book a home visit
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function MenuLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-navy-600 transition hover:bg-navy-50 hover:text-navy-900">
      {icon}
      {label}
    </Link>
  );
}
