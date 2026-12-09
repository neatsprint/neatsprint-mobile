import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { MyDay } from '@/lib/types';

import { useAuth } from '@/providers/auth';

export const myDayKey = ['my-day'] as const;

export function useMyDay() {
  const { state } = useAuth();
  return useQuery({
    queryKey: myDayKey,
    queryFn: () => api.get<MyDay>('/tasks/my-day'),
    enabled: state === 'signedIn',
  });
}
