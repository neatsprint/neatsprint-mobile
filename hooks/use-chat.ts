import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import {
  chatKeys,
  listChatChannels,
  listChatMessages,
  listTenantUsers,
  markChannelRead,
  mergeMessages,
  sendChatMessage,
  tombstoneMessage,
  upsertMessage,
} from '@/lib/chat';
import type { ChatEvent } from '@/lib/chat-socket';
import { newUuidv7 } from '@/lib/random';
import type { ChatChannel, ChatMessage, TenantUser } from '@/lib/types';

import { useAuth } from '@/providers/auth';
import { useChat } from '@/providers/chat';

const PAGE_SIZE = 50;

export function useChatChannels() {
  const { state } = useAuth();
  return useQuery({
    queryKey: chatKeys.channels,
    queryFn: listChatChannels,
    enabled: state === 'signedIn',
    staleTime: 30_000,
  });
}

/** `author_id` → display name, used by every chat bubble. */
export function useTenantNames(): Map<string, TenantUser> {
  const { state } = useAuth();
  const query = useQuery({
    queryKey: chatKeys.users,
    queryFn: listTenantUsers,
    enabled: state === 'signedIn',
    staleTime: 5 * 60_000,
  });
  return useMemo(() => {
    const map = new Map<string, TenantUser>();
    for (const user of query.data ?? []) {
      map.set(user.id, user);
    }
    return map;
  }, [query.data]);
}

type MessagePages = InfiniteData<ChatMessage[], string | undefined>;

function withPage(
  data: MessagePages | undefined,
  pageIndex: number,
  update: (page: ChatMessage[]) => ChatMessage[],
): MessagePages | undefined {
  if (!data) {
    return data;
  }
  return {
    ...data,
    pages: data.pages.map((page, index) => (index === pageIndex ? update(page) : page)),
  };
}

export function useChannelMessages(channelId: string | undefined) {
  const { state } = useAuth();
  const query = useInfiniteQuery({
    queryKey: chatKeys.messages(channelId ?? ''),
    queryFn: ({ pageParam }) =>
      listChatMessages(channelId ?? '', { before: pageParam, limit: PAGE_SIZE }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.length === PAGE_SIZE ? lastPage[0]?.id : undefined,
    enabled: state === 'signedIn' && Boolean(channelId),
    staleTime: 15_000,
  });

  const messages = useMemo(() => {
    if (!query.data) {
      return [] as ChatMessage[];
    }
    return mergeMessages([], query.data.pages.flat());
  }, [query.data]);

  return { ...query, messages };
}

/**
 * Live updates for the open thread: append, edit and tombstone messages in the cache,
 * then tell the server the thread has been read.
 */
export function useChannelLive(channelId: string | undefined, enabled = true) {
  const { subscribe, status } = useChat();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!channelId || !enabled || status !== 'online') {
      return;
    }
    return subscribe(channelId, (event: ChatEvent) => {
      const key = chatKeys.messages(channelId);
      if (event.type === 'message' && event.message) {
        const message = event.message;
        queryClient.setQueryData<MessagePages>(key, (data) =>
          withPage(data, 0, (page) => upsertMessage(page, message)),
        );
        queryClient.setQueryData<ChatChannel[]>(chatKeys.channels, (channels) =>
          channels?.map((channel) =>
            channel.id === channelId
              ? { ...channel, last_message_at: message.created_at }
              : channel,
          ),
        );
      } else if (event.type === 'message_updated' && event.message) {
        const message = event.message;
        queryClient.setQueryData<MessagePages>(key, (data) =>
          withPage(data, 0, (page) => upsertMessage(page, message)),
        );
      } else if (event.type === 'message_deleted' && event.id) {
        const messageId = event.id;
        queryClient.setQueryData<MessagePages>(key, (data) =>
          withPage(data, 0, (page) => tombstoneMessage(page, messageId)),
        );
      }
    });
  }, [channelId, enabled, status, subscribe, queryClient]);
}

/** Mark the thread read once per newest message id; repeat calls are cheap but pointless. */
export function useMarkRead(channelId: string | undefined, newestId: string | undefined) {
  const { status } = useChat();
  const lastRead = useRef<string | null>(null);
  useEffect(() => {
    if (!channelId || !newestId || status !== 'online' || lastRead.current === newestId) {
      return;
    }
    lastRead.current = newestId;
    void markChannelRead(channelId, newestId).catch(() => {
      // The unread badge is cosmetic; the next visit retries.
      lastRead.current = null;
    });
  }, [channelId, newestId, status]);
}

export function useSendChatMessage(channelId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      if (!channelId) {
        throw new Error('No channel selected.');
      }
      return sendChatMessage(channelId, body, newUuidv7());
    },
    onSuccess: (message) => {
      queryClient.setQueryData<MessagePages>(chatKeys.messages(message.channel_id), (data) =>
        withPage(data, 0, (page) => upsertMessage(page, message)),
      );
      queryClient.setQueryData<ChatChannel[]>(chatKeys.channels, (channels) =>
        channels?.map((channel) =>
          channel.id === message.channel_id
            ? {
                ...channel,
                last_message_at: message.created_at,
                unread_count: 0,
              }
            : channel,
        ),
      );
    },
  });
}
