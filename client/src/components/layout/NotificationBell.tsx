import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellRing, CheckCheck, FileText, FlaskConical } from 'lucide-react';
import { api } from '@/services/api';
import { useNotificationsQuery } from '@/hooks/useNotifications';
import { cn, formatDateTime } from '@/lib/utils';
import { LoadingMessage } from '@/components/ui/Feedback';
import type { Notification } from '@/types';

function notificationLink(notification: Notification): string {
  if (notification.entity_type === 'report' && notification.entity_id) return `/dashboard/reports/${notification.entity_id}`;
  if (notification.entity_type === 'booking' && notification.entity_id) return `/dashboard/bookings/${notification.entity_id}`;
  return '/dashboard/notifications';
}

export function NotificationBell({ align = 'right' }: { align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading } = useNotificationsQuery();

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const readMutation = useMutation({
    mutationFn: (id: string) => api.notifications.read(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const readAllMutation = useMutation({
    mutationFn: () => api.notifications.readAll(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unread = data?.unread ?? 0;
  const items = (data?.notifications ?? []).slice(0, 6);

  const openNotification = (notification: Notification) => {
    if (!notification.is_read) readMutation.mutate(notification.id);
    setOpen(false);
    navigate(notificationLink(notification));
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-navy-200 bg-surface text-navy-500 shadow-sm transition hover:border-navy-300 hover:text-navy-900"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        {unread > 0 ? <BellRing className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />}
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-surface">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={cn(
              'absolute top-[calc(100%+8px)] z-50 w-[340px] overflow-hidden rounded-2xl border border-navy-100 bg-surface shadow-lift',
              align === 'right' ? 'right-0' : 'left-0',
            )}
          >
            <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
              <p className="text-sm font-semibold text-navy-900">Notifications</p>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => readAllMutation.mutate()}
                  disabled={readAllMutation.isPending}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 transition hover:text-brand-800 disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </button>
              )}
            </div>
            <div className="max-h-[360px] overflow-y-auto">
              {isLoading ? (
                <div className="p-4" role="status" aria-live="polite" aria-busy="true">
                  <LoadingMessage label="Loading your notifications…" />
                  <div className="mt-3 space-y-3" aria-hidden>
                    {[0, 1, 2].map((key) => (
                      <div key={key} className="skeleton h-14 w-full rounded-xl" />
                    ))}
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                  <Bell className="h-7 w-7 text-navy-200" />
                  <p className="text-sm font-medium text-navy-500">No notifications yet</p>
                  <p className="text-xs text-navy-400">Booking updates and published reports will appear here.</p>
                </div>
              ) : (
                items.map((notification) => (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => openNotification(notification)}
                    className={cn(
                      'flex w-full gap-3 border-b border-navy-50 px-4 py-3 text-left transition last:border-0 hover:bg-navy-50/70',
                      !notification.is_read && 'bg-brand-50/40',
                    )}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-600 ring-1 ring-navy-100">
                      {notification.type.includes('report') ? <FileText className="h-4 w-4" /> : <FlaskConical className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-navy-900">{notification.title}</span>
                        {!notification.is_read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-navy-500">{notification.message}</span>
                      <span className="mt-1 block text-[10px] font-medium uppercase tracking-wide text-navy-300">
                        {formatDateTime(notification.created_at)}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
            <Link
              to="/dashboard/notifications"
              onClick={() => setOpen(false)}
              className="block border-t border-navy-100 bg-navy-50/60 px-4 py-2.5 text-center text-xs font-semibold text-navy-600 transition hover:bg-navy-100/70 hover:text-navy-900"
            >
              View all notifications
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
