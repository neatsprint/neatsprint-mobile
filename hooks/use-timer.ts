import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { stopPlan } from '@/lib/timer';
import type { WorkSession } from '@/lib/types';

import { useAuth } from '@/providers/auth';

export const currentTimerKey = ['work', 'current'] as const;

/** The running (or paused) session for the signed-in user, refreshed every 30 seconds. */
export function useCurrentTimer() {
  const { state } = useAuth();
  return useQuery({
    queryKey: currentTimerKey,
    queryFn: () => api.get<WorkSession | null>('/work/current'),
    enabled: state === 'signedIn',
    refetchInterval: 30_000,
  });
}

export type StopResult = 'requested' | 'stopped';

/**
 * Stop the running timer.
 *
 * A desktop-owned session is stopped by the agent (`POST /work/timer/stop-remote`, 202) so the
 * entry keeps its idle segments; a web-started session has no device and is stopped directly.
 * If the device is gone, fall back to the server stop rather than leaving the timer running.
 */
export function useStopTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (session: WorkSession): Promise<StopResult> => {
      if (stopPlan(session) === 'server') {
        await api.post('/work/stop', {});
        return 'stopped';
      }
      try {
        await api.post('/work/timer/stop-remote', {});
        return 'requested';
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.code === 'no_active_session') {
            return 'stopped';
          }
          if (error.code === 'no_device' || error.code === 'device_not_found') {
            await api.post('/work/stop', {});
            return 'stopped';
          }
        }
        throw error;
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: currentTimerKey });
    },
  });
}
