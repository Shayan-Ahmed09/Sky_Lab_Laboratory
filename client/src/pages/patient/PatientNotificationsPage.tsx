import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Bell, BellOff, CheckCheck, FileText, FlaskConical } from 'lucide-react';
import { api } from '@/services/api';
import { useNotificationsQuery } from '@/hooks/useNotifications';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { cn, formatDateTime } from '@/lib/utils';
import type { Notification } from '@/types';

export default function PatientNotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { data, isLoading, isError, error, refetch } = useNotificationsQuery();
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const readMutation = useMutation({
    mutationFn: (id: string) => api.notifications.read(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const readAllMutation = useMutation({
    mutationFn: () => api.notifications.readAll(),
    onSuccess: () => {
      toast.success('All notifications marked as read');
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['patient'] });
    },
  });

  const items = (data?.notifications ?? []).filter((item) => (unreadOnly ? !item.is_read : true));
  const unread = data?.unread ?? 0;

  const open = (notification: Notification) => {
    if (!notification.is_read) readMutation.mutate(notification.id);
    if (notification.entity_type === 'report' && notification.entity_id) {
      navigate(`/dashboard/reports/${notification.entity_id}`);
    } else if (notification.entity_type === 'booking' && notification.entity_id) {
      navigate(`/dashboard/bookings/${notification.entity_id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Notifications</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Updates & alerts</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Booking progress, collection updates and newly published reports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-navy-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={cn('rounded-md px-3 py-1.5 text-[11px] font-semibold transition', !unreadOnly ? 'bg-navy-900 text-white' : 'text-navy-500 hover:text-navy-900')}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={cn('rounded-md px-3 py-1.5 text-[11px] font-semibold transition', unreadOnly ? 'bg-navy-900 text-white' : 'text-navy-500 hover:text-navy-900')}
            >
              Unread {unread > 0 && <span className="ml-1 rounded-full bg-brand-500 px-1.5 text-[9px] text-white">{unread}</span>}
            </button>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={unread === 0 || readAllMutation.isPending}
            loading={readAllMutation.isPending}
            onClick={() => readAllMutation.mutate()}
            leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
          >
            Mark all read
          </Button>
        </div>
      </div>

      <div className="surface overflow-hidden">
        {isError ? (
          <div className="p-4">
            <ErrorState
              title="Notifications could not be loaded"
              message={(error as Error)?.message}
              onRetry={() => void refetch()}
            />
          </div>
        ) : isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={unreadOnly ? <BellOff className="h-6 w-6" /> : <Bell className="h-6 w-6" />}
            title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
            description={
              unreadOnly
                ? 'You are all caught up. Switch to All to review past notifications.'
                : 'When your booking moves through review, collection and processing — or a report is published — updates appear here.'
            }
          />
        ) : (
          <div className="divide-y divide-navy-100">
            {items.map((notification, index) => (
              <motion.button
                key={notification.id}
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: index * 0.02 }}
                onClick={() => open(notification)}
                className={cn(
                  'flex w-full items-start gap-3.5 px-4 py-4 text-left transition hover:bg-navy-50/70 sm:px-5',
                  !notification.is_read && 'bg-brand-50/40',
                )}
              >
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', !notification.is_read ? 'bg-brand-100 text-brand-700' : 'bg-navy-50 text-navy-400')}>
                  {notification.type.includes('report') ? <FileText className="h-5 w-5" /> : <FlaskConical className="h-5 w-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-navy-900">{notification.title}</span>
                    {!notification.is_read && <span className="rounded-full bg-brand-500 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-white">New</span>}
                  </span>
                  <span className="mt-1 block text-[12px] leading-relaxed text-navy-500">{notification.message}</span>
                  <span className="mt-1.5 block text-[10px] font-medium text-navy-300">{formatDateTime(notification.created_at)}</span>
                </span>
              </motion.button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
