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

import { mintChatTicket } from '@/lib/chat';
import { ChatSocket, type ChatEvent, type ChatSocketStatus } from '@/lib/chat-socket';
import { WS_BASE_URL } from '@/lib/config';
import { logError, logEvent } from '@/lib/logging';

import { useAuth } from '@/providers/auth';

interface ChatContextValue {
  status: ChatSocketStatus;
  /** Register a listener for one channel; returns the unsubscribe function. */
  subscribe: (channelId: string, handler: (event: ChatEvent) => void) => () => void;
  sendTyping: (channelId: string) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

type Listener = (event: ChatEvent) => void;

/**
 * Owns the single chat socket for the app.
 *
 * Screens subscribe per channel; the provider ref-counts those subscriptions so moving
 * between threads never churns the connection and presence stays stable.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  const [status, setStatus] = useState<ChatSocketStatus>('idle');
  const socketRef = useRef<ChatSocket | null>(null);
  const listeners = useRef(new Map<string, Set<Listener>>());
  const refCounts = useRef(new Map<string, number>());

  useEffect(() => {
    if (state !== 'signedIn') {
      socketRef.current?.close();
      socketRef.current = null;
      return;
    }

    const listenerMap = listeners.current;
    const countMap = refCounts.current;

    const socket = new ChatSocket({
      url: `${WS_BASE_URL}/chat/ws`,
      mintTicket: mintChatTicket,
      onStatus: setStatus,
      onEvent: (event) => {
        const channelId = event.channel_id;
        if (!channelId) {
          return;
        }
        for (const handler of listeners.current.get(channelId) ?? []) {
          try {
            handler(event);
          } catch (error) {
            logError('chat_listener_failed', error, { code: 'listener' });
          }
        }
      },
      onTicketError: (error) => {
        logError('chat_ticket_failed', error, { reason: 'ticket' });
      },
    });
    socketRef.current = socket;
    socket.start();
    logEvent('chat_socket_started', { screen: 'chat' });

    return () => {
      socket.close();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      listenerMap.clear();
      countMap.clear();
    };
  }, [state]);

  const subscribe = useCallback((channelId: string, handler: Listener) => {
    const handlers = listeners.current.get(channelId) ?? new Set<Listener>();
    handlers.add(handler);
    listeners.current.set(channelId, handlers);

    const count = (refCounts.current.get(channelId) ?? 0) + 1;
    refCounts.current.set(channelId, count);
    if (count === 1) {
      socketRef.current?.subscribe(channelId);
    }

    return () => {
      const current = listeners.current.get(channelId);
      if (current) {
        current.delete(handler);
        if (current.size === 0) {
          listeners.current.delete(channelId);
        }
      }
      const remaining = (refCounts.current.get(channelId) ?? 1) - 1;
      if (remaining <= 0) {
        refCounts.current.delete(channelId);
        socketRef.current?.unsubscribe(channelId);
      } else {
        refCounts.current.set(channelId, remaining);
      }
    };
  }, []);

  const sendTyping = useCallback((channelId: string) => {
    socketRef.current?.sendTyping(channelId);
  }, []);

  const value = useMemo<ChatContextValue>(
    () => ({
      status: state === 'signedIn' ? status : 'idle',
      subscribe,
      sendTyping,
    }),
    [state, status, subscribe, sendTyping],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) {
    throw new Error('useChat must be used inside ChatProvider');
  }
  return value;
}
