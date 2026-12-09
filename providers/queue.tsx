import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import {
  offlineQueue,
  type QueueEntry,
} from '@/lib/offline-queue';
import { flushQueue } from '@/lib/queue-sync';
import type { ItemStatus } from '@/lib/types';

import { useAuth } from '@/providers/auth';

interface QueueContextValue {
  entries: QueueEntry[];
  pending: number;
  failed: number;
  busy: boolean;
  enqueueTime: (input: {
    itemId: string | null;
    projectId: string | null;
    startedAt: string;
    endedAt: string;
    durationSeconds: number;
    comment?: string;
  }) => Promise<QueueEntry>;
  enqueueTransition: (input: {
    itemId: string;
    status: ItemStatus;
    reason?: string;
  }) => Promise<QueueEntry>;
  flushNow: (force?: boolean) => Promise<void>;
  discardFailed: () => Promise<void>;
}

const QueueContext = createContext<QueueContextValue | null>(null);

export function QueueProvider({ children }: { children: ReactNode }) {
  const { state, user } = useAuth();
  const queryClient = useQueryClient();
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const flushing = useRef(false);
  const dirty = useRef(false);
  const previousUser = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    setEntries(await offlineQueue.list());
  }, []);

  const flushNow = useCallback(
    async (force = false): Promise<void> => {
      if (flushing.current) {
        dirty.current = true;
        return;
      }
      flushing.current = true;
      setBusy(true);
      try {
        let runAgain = true;
        while (runAgain) {
          dirty.current = false;
          const result = await flushQueue(offlineQueue, api, { force });
          await refresh();
          if (result.synced > 0) {
            void queryClient.invalidateQueries({ queryKey: ['my-day'] });
            void queryClient.invalidateQueries({ queryKey: ['item'] });
            void queryClient.invalidateQueries({ queryKey: ['work-today'] });
          }
          runAgain = dirty.current;
        }
      } catch {
        // Keep the queue; the next foreground/interval retries. Individual failures are recorded
        // with backoff inside flushQueue.
      } finally {
        flushing.current = false;
        setBusy(false);
      }
    },
    [queryClient, refresh],
  );

  useEffect(() => {
    if (state !== 'signedIn') {
      return;
    }
    let cancelled = false;
    void (async () => {
      const list = await offlineQueue.list();
      if (cancelled) {
        return;
      }
      setEntries(list);
      void flushNow(false);
    })();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void flushNow(false);
      }
    });
    const timer = setInterval(() => void flushNow(false), 30_000);
    return () => {
      cancelled = true;
      subscription.remove();
      clearInterval(timer);
    };
  }, [state, flushNow]);

  useEffect(() => {
    if (state === 'signedIn' && user) {
      if (previousUser.current && previousUser.current !== user.id) {
        void offlineQueue.clear().then(refresh);
      }
      previousUser.current = user.id;
    }
  }, [state, user, refresh]);

  const enqueueTime = useCallback<QueueContextValue['enqueueTime']>(
    async (input) => {
      const entry = await offlineQueue.enqueue({ kind: 'time', ...input });
      await refresh();
      void flushNow(false);
      return entry;
    },
    [flushNow, refresh],
  );

  const enqueueTransition = useCallback<QueueContextValue['enqueueTransition']>(
    async (input) => {
      const entry = await offlineQueue.enqueue({ kind: 'transition', ...input });
      await refresh();
      void flushNow(false);
      return entry;
    },
    [flushNow, refresh],
  );

  const discardFailed = useCallback(async () => {
    const failed = (await offlineQueue.list()).filter((entry) => entry.failed);
    for (const entry of failed) {
      await offlineQueue.remove(entry.clientId);
    }
    await refresh();
  }, [refresh]);

  const value = useMemo<QueueContextValue>(
    () => ({
      entries,
      pending: entries.filter((entry) => !entry.failed).length,
      failed: entries.filter((entry) => entry.failed).length,
      busy,
      enqueueTime,
      enqueueTransition,
      flushNow,
      discardFailed,
    }),
    [entries, busy, enqueueTime, enqueueTransition, flushNow, discardFailed],
  );

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const value = useContext(QueueContext);
  if (!value) {
    throw new Error('useQueue must be used inside QueueProvider');
  }
  return value;
}
