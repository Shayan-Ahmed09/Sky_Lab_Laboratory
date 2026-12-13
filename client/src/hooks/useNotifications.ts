import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';

export function useNotificationsQuery() {
  const { status } = useAuth();
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.notifications.list(),
    enabled: status === 'authenticated',
    refetchInterval: 60_000,
    staleTime: 20_000,
  });
}
