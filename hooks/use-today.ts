import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';

import { useAuth } from '@/providers/auth';

export interface WorkToday {
  current: { id: string; started_at: string } | null;
  total_seconds: number;
  idle_seconds: number;
}

export function useToday() {
  const { state } = useAuth();
  return useQuery({
    queryKey: ['work-today'],
    queryFn: () => api.get<WorkToday>('/work/today'),
    enabled: state === 'signedIn',
  });
}
