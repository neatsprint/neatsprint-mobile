/**
 * Chat REST helpers for the mobile client (`P2-T10`).
 *
 * The phone uses the same API as web and desktop and never talks to the chat database directly.
 * Live updates arrive over the ticket-authenticated WebSocket in `lib/chat-socket.ts`; the
 * cache-merge rules shared by both live in `lib/chat-core.ts`.
 */
import { api } from '@/lib/api';
import type {
  ChatChannel,
  ChatMessage,
  ChatTicket,
  TenantUser,
} from '@/lib/types';

export { chatKeys, initials, mergeMessages, tombstoneMessage, upsertMessage } from '@/lib/chat-core';

const USERS_PAGE_SIZE = 200;

export function listChatChannels(): Promise<ChatChannel[]> {
  return api.get<ChatChannel[]>('/chat/channels');
}

export function listChatMessages(
  channelId: string,
  options: { before?: string; limit?: number } = {},
): Promise<ChatMessage[]> {
  const params = new URLSearchParams();
  if (options.before) {
    params.set('before', options.before);
  }
  params.set('limit', String(options.limit ?? 50));
  return api.get<ChatMessage[]>(
    `/chat/channels/${encodeURIComponent(channelId)}/messages?${params.toString()}`,
  );
}

export function sendChatMessage(
  channelId: string,
  body: string,
  clientId: string,
): Promise<ChatMessage> {
  return api.post<ChatMessage>(
    `/chat/channels/${encodeURIComponent(channelId)}/messages`,
    { body, client_id: clientId, mentions: [] },
    { idempotencyKey: clientId },
  );
}

export function markChannelRead(channelId: string, messageId: string): Promise<unknown> {
  return api.post(`/chat/channels/${encodeURIComponent(channelId)}/read`, {
    message_id: messageId,
  });
}

export async function mintChatTicket(): Promise<string> {
  const ticket = await api.post<ChatTicket>('/chat/tickets', { client: 'MOBILE' });
  return ticket.ticket;
}

/** Author names for chat bubbles. Every role holds `core:user:read`. */
export async function listTenantUsers(): Promise<TenantUser[]> {
  const users = await api.get<TenantUser[]>(
    `/iam/users?page=1&per_page=${USERS_PAGE_SIZE}`,
  );
  return users;
}
