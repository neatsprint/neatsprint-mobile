import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { Item } from '@/lib/types';

import { useAuth } from '@/providers/auth';

export function useItem(id: string | undefined) {
  const { state } = useAuth();
  return useQuery({
    queryKey: ['item', id],
    queryFn: () => api.get<Item>(`/tasks/backlog/${id}`),
    enabled: state === 'signedIn' && Boolean(id),
  });
}
