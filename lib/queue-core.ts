import type { ItemStatus } from '@/lib/types';

/** Minimal key/value surface so the queue can be unit-tested without a device. */
export interface QueueKeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface QueueMeta {
  clientId: string;
  /** ISO timestamp of when the write was queued. */
  queuedAt: string;
  attempts: number;
  /** Epoch milliseconds before which a retry should not run. */
  nextAttemptAt: number;
  lastError?: string;
  /** Set when the server rejected the write with a non-retryable 4xx. */
  failed?: boolean;
}

export interface QueuedTimeEntry extends QueueMeta {
  kind: 'time';
  itemId: string | null;
  projectId: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  comment?: string;
}

export interface QueuedTransition extends QueueMeta {
  kind: 'transition';
  itemId: string;
  status: ItemStatus;
  reason?: string;
}

export type QueueEntry = QueuedTimeEntry | QueuedTransition;

export type NewQueueEntry =
  | Omit<QueuedTimeEntry, keyof QueueMeta | 'kind'> & { kind: 'time'; clientId?: string }
  | Omit<QueuedTransition, keyof QueueMeta | 'kind'> & { kind: 'transition'; clientId?: string };

export interface QueueStorage {
  list(): Promise<QueueEntry[]>;
  save(entry: QueueEntry): Promise<void>;
  remove(clientId: string): Promise<void>;
  clear(): Promise<void>;
}

const ENTRY_PREFIX = 'neatsprint.queue.entry.';
const INDEX_PREFIX = 'neatsprint.queue.index.';
const INDEX_CHUNK = 25;

export class QueueFullError extends Error {
  constructor(limit: number) {
    super(`The offline queue holds at most ${limit} changes. Sync before adding more.`);
    this.name = 'QueueFullError';
  }
}

function isQueueEntry(value: unknown): value is QueueEntry {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const entry = value as Record<string, unknown>;
  if (entry.kind !== 'time' && entry.kind !== 'transition') {
    return false;
  }
  if (typeof entry.clientId !== 'string' || typeof entry.queuedAt !== 'string') {
    return false;
  }
  if (typeof entry.attempts !== 'number' || typeof entry.nextAttemptAt !== 'number') {
    return false;
  }
  if (entry.kind === 'time') {
    return (
      typeof entry.startedAt === 'string' &&
      typeof entry.endedAt === 'string' &&
      typeof entry.durationSeconds === 'number'
    );
  }
  return typeof entry.itemId === 'string' && typeof entry.status === 'string';
}

/**
 * Queue entries live in the OS secure store: one encrypted key per entry plus a chunked index.
 * That satisfies MOB-02 (encrypted at rest, minimum fields) without a native SQLCipher build, and
 * keeps each value below the SecureStore size guidance. The index is chunked so it cannot outgrow
 * the 2 KB value limit as the queue fills.
 */export function createQueueStorage(store: QueueKeyValueStore): QueueStorage {
  async function readIndex(): Promise<string[]> {
    const ids: string[] = [];
    for (let chunk = 0; ; chunk += 1) {
      const raw = await store.get(`${INDEX_PREFIX}${chunk}`);
      if (raw === null) {
        break;
      }
      ids.push(...raw.split(',').filter(Boolean));
    }
    return [...new Set(ids)];
  }

  async function writeIndex(ids: string[]): Promise<void> {
    const chunks: string[] = [];
    for (let index = 0; index < ids.length; index += INDEX_CHUNK) {
      chunks.push(ids.slice(index, index + INDEX_CHUNK).join(','));
    }
    for (let chunk = 0; chunk < chunks.length; chunk += 1) {
      await store.set(`${INDEX_PREFIX}${chunk}`, chunks[chunk]!);
    }
    for (let chunk = chunks.length; ; chunk += 1) {
      const key = `${INDEX_PREFIX}${chunk}`;
      if ((await store.get(key)) === null) {
        break;
      }
      await store.delete(key);
    }
  }

  return {
    async list() {
      const ids = await readIndex();
      const entries: QueueEntry[] = [];
      for (const id of ids) {
        const raw = await store.get(`${ENTRY_PREFIX}${id}`);
        if (raw === null) {
          continue;
        }
        try {
          const parsed: unknown = JSON.parse(raw);
          if (isQueueEntry(parsed)) {
            entries.push(parsed);
          }
        } catch {
          // A corrupt entry is skipped; the next flush will not see it and the index is cleaned
          // when the queue is cleared.
        }
      }
      return entries.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
    },

    async save(entry) {
      await store.set(`${ENTRY_PREFIX}${entry.clientId}`, JSON.stringify(entry));
      const ids = await readIndex();
      if (!ids.includes(entry.clientId)) {
        await writeIndex([...ids, entry.clientId]);
      }
    },

    async remove(clientId) {
      await store.delete(`${ENTRY_PREFIX}${clientId}`);
      const ids = await readIndex();
      if (ids.includes(clientId)) {
        await writeIndex(ids.filter((id) => id !== clientId));
      }
    },

    async clear() {
      const ids = await readIndex();
      for (const id of ids) {
        await store.delete(`${ENTRY_PREFIX}${id}`);
      }
      for (let chunk = 0; ; chunk += 1) {
        const key = `${INDEX_PREFIX}${chunk}`;
        if ((await store.get(key)) === null) {
          break;
        }
        await store.delete(key);
      }
    },
  };
}

export interface OfflineQueue {
  list(): Promise<QueueEntry[]>;
  enqueue(input: NewQueueEntry): Promise<QueueEntry>;
  put(entry: QueueEntry): Promise<void>;
  remove(clientId: string): Promise<void>;
  clear(): Promise<void>;
}

export function createOfflineQueue(options: {
  storage: QueueStorage;
  now?: () => number;
  newId?: () => string;
  maxEntries?: number;
}): OfflineQueue {
  const now = options.now ?? (() => Date.now());
  const newId = options.newId ?? (() => `local-${now()}-${Math.random().toString(36).slice(2)}`);
  const maxEntries = options.maxEntries ?? 100;
  let chain: Promise<unknown> = Promise.resolve();

  function serial<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  return {
    list: () => serial(() => options.storage.list()),

    enqueue: (input) =>
      serial(async () => {
        const existing = await options.storage.list();
        if (existing.length >= maxEntries) {
          throw new QueueFullError(maxEntries);
        }
        const queuedAt = new Date(now()).toISOString();
        const entry = {
          ...input,
          clientId: input.clientId ?? newId(),
          queuedAt,
          attempts: 0,
          nextAttemptAt: 0,
        } as QueueEntry;
        await options.storage.save(entry);
        return entry;
      }),

    put: (entry) => serial(() => options.storage.save(entry)),

    remove: (clientId) => serial(() => options.storage.remove(clientId)),

    clear: () => serial(() => options.storage.clear()),
  };
}
