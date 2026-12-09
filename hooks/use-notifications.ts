import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { NotificationItem } from '@/lib/types';

import { useAuth } from '@/providers/auth';

export const notificationKeys = {
  all: ['iam', 'notifications'] as const,
};

export function useNotifications() {
  const { state } = useAuth();
  return useQuery({
    queryKey: notificationKeys.all,
    queryFn: () => api.get<NotificationItem[]>('/iam/notifications?limit=50'),
    enabled: state === 'signedIn',
    staleTime: 20_000,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<NotificationItem>(`/iam/notifications/${id}/read`),
    onSuccess: (updated) => {
      queryClient.setQueryData<NotificationItem[]>(notificationKeys.all, (items) =>
        items?.map((item) => (item.id === updated.id ? updated : item)),
      );
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ updated: number }>('/iam/notifications/read-all'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}
