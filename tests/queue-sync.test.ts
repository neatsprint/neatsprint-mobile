import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { createOfflineQueue, createQueueStorage, type QueueKeyValueStore } from '@/lib/queue-core';
import { backoffMs, batchKey, flushQueue, type FlushApi } from '@/lib/queue-sync';

const NOW = 1_700_000_000_000;

function memoryStore(): QueueKeyValueStore {
  const map = new Map<string, string>();
  return {
    get: async (key) => map.get(key) ?? null,
    set: async (key, value) => {
      map.set(key, value);
    },
    delete: async (key) => {
      map.delete(key);
    },
  };
}

function newQueue() {
  let counter = 0;
  return createOfflineQueue({
    storage: createQueueStorage(memoryStore()),
    now: () => NOW,
    newId: () => {
      counter += 1;
      return `00000000-0000-7000-8000-${String(counter).padStart(12, '0')}`;
    },
  });
}

function timeEntry(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'time' as const,
    itemId: 'item-1',
    projectId: 'project-1',
    startedAt: '2026-12-09T09:00:00.000Z',
    endedAt: '2026-12-09T09:30:00.000Z',
    durationSeconds: 1800,
    comment: 'Reviewed the backlog',
    ...overrides,
  };
}

function api(handler: () => Promise<unknown>) {
  const calls: { path: string; body: unknown; options?: { idempotencyKey?: string } }[] = [];
  const client: FlushApi = {
    post: vi.fn(async (path, body, options) => {
      calls.push({ path, body, options });
      return handler() as never;
    }),
  };
  return { client, calls };
}

describe('flushQueue', () => {
  it('sends manual time through /work/sync with an idempotency key and clears it', async () => {
    const queue = newQueue();
    await queue.enqueue(timeEntry());
    const { client, calls } = api(async () => ({ created: ['entry'], skipped: [] }));

    const result = await flushQueue(queue, client, { now: () => NOW });

    expect(result).toEqual({ synced: 1, pending: 0, failed: 0 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.path).toBe('/work/sync');
    expect(calls[0]?.options?.idempotencyKey).toMatch(/^mobile-/);
    const entries = (calls[0]?.body as { entries: Record<string, unknown>[] }).entries;
    expect(entries[0]).toMatchObject({
      client_id: '00000000-0000-7000-8000-000000000001',
      item_id: 'item-1',
      duration_seconds: 1800,
      source: 'MANUAL',
      comment: 'Reviewed the backlog',
    });
    await expect(queue.list()).resolves.toEqual([]);
  });

  it('batches several time entries into one request', async () => {
    const queue = newQueue();
    await queue.enqueue(timeEntry());
    await queue.enqueue(timeEntry());
    const { client, calls } = api(async () => ({ created: [], skipped: [] }));

    const result = await flushQueue(queue, client, { now: () => NOW });

    expect(result.synced).toBe(2);
    expect(calls).toHaveLength(1);
    expect((calls[0]?.body as { entries: unknown[] }).entries).toHaveLength(2);
  });

  it('backs off on a network failure and retries when due', async () => {
    const queue = newQueue();
    await queue.enqueue(timeEntry());
    const { client, calls } = api(async () => {
      throw new ApiError(0, 'network_error', { detail: 'The server could not be reached.' });
    });

    const first = await flushQueue(queue, client, { now: () => NOW });

    expect(first).toEqual({ synced: 0, pending: 1, failed: 0 });
    const [entry] = await queue.list();
    expect(entry?.attempts).toBe(1);
    expect(entry?.nextAttemptAt).toBe(NOW + 30_000);
    expect(entry?.failed).toBeUndefined();
    expect(entry?.lastError).toBe('The server could not be reached.');

    await flushQueue(queue, client, { now: () => NOW + 1_000 });
    expect(calls).toHaveLength(1);

    await flushQueue(queue, client, { now: () => NOW + 30_001 });
    expect(calls).toHaveLength(2);
  });

  it('marks a 4xx as failed and keeps it for a manual retry', async () => {
    const queue = newQueue();
    await queue.enqueue(timeEntry());
    const { client, calls } = api(async () => {
      throw new ApiError(422, 'invalid_entry', { detail: 'The entry was rejected.' });
    });

    const result = await flushQueue(queue, client, { now: () => NOW });

    expect(result).toEqual({ synced: 0, pending: 0, failed: 1 });
    const [entry] = await queue.list();
    expect(entry?.failed).toBe(true);
    expect(entry?.nextAttemptAt).toBe(NOW + 3_600_000);
    expect(entry?.lastError).toBe('The entry was rejected.');

    await flushQueue(queue, client, { now: () => NOW + 1_000 });
    expect(calls).toHaveLength(1);

    await flushQueue(queue, client, { now: () => NOW + 1_000, force: true });
    expect(calls).toHaveLength(2);
  });

  it('treats 429 and 5xx as retryable', async () => {
    const queue = newQueue();
    await queue.enqueue(timeEntry());
    const { client } = api(async () => {
      throw new ApiError(503, 'unavailable');
    });

    const result = await flushQueue(queue, client, { now: () => NOW });

    expect(result.failed).toBe(0);
    expect(result.pending).toBe(1);
    expect((await queue.list())[0]?.failed).toBeUndefined();
  });

  it('sends a status change to the transition endpoint', async () => {
    const queue = newQueue();
    await queue.enqueue({ kind: 'transition', itemId: 'item-9', status: 'IN_PROGRESS' });
    const { client, calls } = api(async () => ({ id: 'item-9', status: 'IN_PROGRESS' }));

    const result = await flushQueue(queue, client, { now: () => NOW });

    expect(result.synced).toBe(1);
    expect(calls[0]?.path).toBe('/tasks/backlog/item-9/transition');
    expect(calls[0]?.body).toEqual({ status: 'IN_PROGRESS' });
    expect(calls[0]?.options).toBeUndefined();
    await expect(queue.list()).resolves.toEqual([]);
  });

  it('keeps a failed transition visible instead of dropping it', async () => {
    const queue = newQueue();
    await queue.enqueue({ kind: 'transition', itemId: 'item-9', status: 'DONE' });
    const { client } = api(async () => {
      throw new ApiError(422, 'invalid_transition', {
        detail: 'Cannot move from TODO to DONE.',
      });
    });

    const result = await flushQueue(queue, client, { now: () => NOW });

    expect(result.failed).toBe(1);
    expect((await queue.list())[0]?.lastError).toBe('Cannot move from TODO to DONE.');
  });
});

describe('backoffMs', () => {
  it('grows to an hourly cap', () => {
    expect(backoffMs(0)).toBe(30_000);
    expect(backoffMs(1)).toBe(120_000);
    expect(backoffMs(2)).toBe(600_000);
    expect(backoffMs(3)).toBe(1_800_000);
    expect(backoffMs(4)).toBe(3_600_000);
    expect(backoffMs(50)).toBe(3_600_000);
  });
});

describe('batchKey', () => {
  it('is stable regardless of entry order', () => {
    const first = { clientId: 'a', kind: 'time' as const } as never;
    const second = { clientId: 'b', kind: 'time' as const } as never;

    expect(batchKey([first, second])).toBe(batchKey([second, first]));
  });
});
