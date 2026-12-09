import { ApiError } from '@/lib/api-client';
import type { OfflineQueue, QueueEntry, QueuedTimeEntry } from '@/lib/offline-queue';

export interface FlushApi {
  post: <T>(
    path: string,
    body?: unknown,
    options?: { idempotencyKey?: string },
  ) => Promise<T>;
}

export interface FlushResult {
  synced: number;
  pending: number;
  failed: number;
}

/** Mirrors the desktop agent's retry ladder (sync.rs): 30 s, 2 m, 10 m, 30 m, then hourly. */
const BACKOFF_MS = [30_000, 120_000, 600_000, 1_800_000, 3_600_000] as const;
const FAILED_RETRY_MS = 3_600_000;
const MAX_BATCH = 50;

export function backoffMs(attempts: number): number {
  return BACKOFF_MS[Math.min(Math.max(attempts, 0), BACKOFF_MS.length - 1)]!;
}

function isRetryable(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;
  }
  return true;
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    return error.problem?.detail ?? error.message ?? error.code;
  }
  return 'The change could not be sent.';
}

function toSyncEntry(entry: QueuedTimeEntry) {
  return {
    client_id: entry.clientId,
    item_id: entry.itemId,
    project_id: entry.projectId,
    started_at: entry.startedAt,
    ended_at: entry.endedAt,
    duration_seconds: entry.durationSeconds,
    source: 'MANUAL',
    ...(entry.comment ? { comment: entry.comment } : {}),
  };
}

/** Stable key for a batch, independent of ordering; the server also dedupes by `client_id`. */
export function batchKey(entries: QueueEntry[]): string {
  const ids = entries.map((entry) => entry.clientId).sort();
  let hash = 0x811c9dc5;
  for (const id of ids) {
    for (let index = 0; index < id.length; index += 1) {
      hash ^= id.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return `mobile-${hash.toString(36)}-${ids.length}`;
}

/**
 * Push queued writes to the API.
 *
 * Time entries are batched into `POST /work/sync` with an Idempotency-Key and a client UUIDv7 per
 * entry, so a lost response cannot double-log time. Status changes are sent one at a time; a
 * repeated change is a server-side no-op. Transient failures back off; a 4xx marks the entry as
 * failed and leaves it visible for the user to retry or discard.
 */
export async function flushQueue(
  queue: OfflineQueue,
  api: FlushApi,
  options: { now?: () => number; force?: boolean } = {},
): Promise<FlushResult> {
  const now = options.now ?? (() => Date.now());
  const entries = await queue.list();
  const due = entries.filter((entry) => options.force || entry.nextAttemptAt <= now());
  let synced = 0;

  async function recordFailure(entry: QueueEntry, error: unknown): Promise<boolean> {
    const retryable = isRetryable(error);
    const attempts = entry.attempts + 1;
    await queue.put({
      ...entry,
      attempts,
      failed: retryable ? undefined : true,
      nextAttemptAt: now() + (retryable ? backoffMs(entry.attempts) : FAILED_RETRY_MS),
      lastError: errorText(error).slice(0, 240),
    });
    return retryable;
  }

  const timeEntries = due.filter((entry): entry is QueuedTimeEntry => entry.kind === 'time');
  let transient = false;
  for (let index = 0; index < timeEntries.length; index += MAX_BATCH) {
    const batch = timeEntries.slice(index, index + MAX_BATCH);
    try {
      await api.post(
        '/work/sync',
        { entries: batch.map(toSyncEntry) },
        { idempotencyKey: batchKey(batch) },
      );
      for (const entry of batch) {
        await queue.remove(entry.clientId);
      }
      synced += batch.length;
    } catch (error) {
      const retryable = await recordFailure(batch[0]!, error);
      for (const entry of batch.slice(1)) {
        await recordFailure(entry, error);
      }
      if (retryable) {
        transient = true;
        break;
      }
    }
  }

  if (!transient) {
    for (const entry of due.filter((candidate) => candidate.kind === 'transition')) {
      try {
        await api.post(`/tasks/backlog/${entry.itemId}/transition`, {
          status: entry.status,
          ...(entry.reason ? { reason: entry.reason } : {}),
        });
        await queue.remove(entry.clientId);
        synced += 1;
      } catch (error) {
        if (await recordFailure(entry, error)) {
          break;
        }
      }
    }
  }

  const remaining = await queue.list();
  return {
    synced,
    pending: remaining.filter((entry) => !entry.failed).length,
    failed: remaining.filter((entry) => entry.failed).length,
  };
}
