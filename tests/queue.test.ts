import { describe, expect, it } from 'vitest';

import {
  QueueFullError,
  createOfflineQueue,
  createQueueStorage,
  type QueueKeyValueStore,
} from '@/lib/queue-core';

function memoryStore(): QueueKeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (key) => map.get(key) ?? null,
    set: async (key, value) => {
      map.set(key, value);
    },
    delete: async (key) => {
      map.delete(key);
    },
  };
}

const NOW = 1_700_000_000_000;

function newQueue(store: QueueKeyValueStore, options: { maxEntries?: number } = {}) {
  let counter = 0;
  return createOfflineQueue({
    storage: createQueueStorage(store),
    now: () => NOW,
    newId: () => {
      counter += 1;
      return `00000000-0000-7000-8000-${String(counter).padStart(12, '0')}`;
    },
    ...options,
  });
}

function timeEntry() {
  return {
    kind: 'time' as const,
    itemId: 'item-1',
    projectId: 'project-1',
    startedAt: '2026-12-09T09:00:00.000Z',
    endedAt: '2026-12-09T09:30:00.000Z',
    durationSeconds: 1800,
    comment: 'Reviewed the backlog',
  };
}

describe('offline queue', () => {
  it('stores a write with a client id and timestamp', async () => {
    const queue = newQueue(memoryStore());

    const entry = await queue.enqueue(timeEntry());

    expect(entry.clientId).toMatch(/^00000000-0000-7000-8000-/);
    expect(entry.queuedAt).toBe(new Date(NOW).toISOString());
    expect(entry.attempts).toBe(0);
    await expect(queue.list()).resolves.toEqual([entry]);
  });

  it('survives a new queue instance over the same storage', async () => {
    const store = memoryStore();
    await newQueue(store).enqueue(timeEntry());

    const reopened = newQueue(store);

    await expect(reopened.list()).resolves.toHaveLength(1);
  });

  it('keeps the index chunked as the queue grows', async () => {
    const store = memoryStore();
    const queue = newQueue(store, { maxEntries: 100 });

    for (let index = 0; index < 60; index += 1) {
      await queue.enqueue(timeEntry());
    }

    expect(await queue.list()).toHaveLength(60);
    expect(store.map.has('neatsprint.queue.index.0')).toBe(true);
    expect(store.map.has('neatsprint.queue.index.1')).toBe(true);
    expect(store.map.has('neatsprint.queue.index.2')).toBe(true);
    expect(store.map.has('neatsprint.queue.index.3')).toBe(false);
  });

  it('refuses writes past the cap', async () => {
    const queue = newQueue(memoryStore(), { maxEntries: 1 });
    await queue.enqueue(timeEntry());

    await expect(queue.enqueue(timeEntry())).rejects.toBeInstanceOf(QueueFullError);
  });

  it('removes one entry and clears everything', async () => {
    const queue = newQueue(memoryStore());
    const first = await queue.enqueue(timeEntry());
    await queue.enqueue(timeEntry());

    await queue.remove(first.clientId);
    expect(await queue.list()).toHaveLength(1);

    await queue.clear();
    expect(await queue.list()).toEqual([]);
  });

  it('skips a corrupt entry instead of failing the whole queue', async () => {
    const store = memoryStore();
    const queue = newQueue(store);
    const entry = await queue.enqueue(timeEntry());
    store.map.set(`neatsprint.queue.entry.${entry.clientId}`, '{not json');

    await expect(queue.list()).resolves.toEqual([]);
  });
});
