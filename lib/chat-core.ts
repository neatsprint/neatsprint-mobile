/**
 * Pure chat helpers (no API or Expo imports, so Node tests can use them).
 *
 * The socket and the React Query cache both merge message batches through these rules, which
 * keeps live updates, cursor pages and optimistic sends consistent.
 */
import type { ChatMessage } from '@/lib/types';

export const chatKeys = {
  all: ['chat'] as const,
  channels: ['chat', 'channels'] as const,
  messages: (channelId: string) => ['chat', 'messages', channelId] as const,
  users: ['iam', 'users'] as const,
};

function timestamp(value: string | null | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Merge a batch into a chronological message list.
 *
 * - One entry per id; a newer copy replaces the cached one (edits and tombstones).
 * - Order is `created_at`, then id, so two messages in the same millisecond stay stable.
 */
export function mergeMessages(
  existing: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) {
    byId.set(message.id, message);
  }
  for (const message of incoming) {
    byId.set(message.id, message);
  }
  return [...byId.values()].sort((left, right) => {
    const delta = timestamp(left.created_at) - timestamp(right.created_at);
    if (delta !== 0) {
      return delta;
    }
    return left.id.localeCompare(right.id);
  });
}

/** Replace one message in place, appending it when it is not cached yet. */
export function upsertMessage(
  existing: readonly ChatMessage[],
  message: ChatMessage,
): ChatMessage[] {
  return mergeMessages(existing, [message]);
}

/** Soft-delete: keep the row so the thread layout does not jump, hide the body. */
export function tombstoneMessage(
  existing: readonly ChatMessage[],
  messageId: string,
): ChatMessage[] {
  return existing.map((message) =>
    message.id === messageId
      ? { ...message, body: null, deleted: true, mentions: [] }
      : message,
  );
}

/** Split "Ada Lovelace" into `AL` for the avatar chip. */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}
