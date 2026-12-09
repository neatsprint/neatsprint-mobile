/**
 * Ticket-authenticated chat socket (`P2-T10`, ADR-034).
 *
 * React Native cannot set an `Authorization` header on a WebSocket, so the client mints a
 * single-use ticket over REST (`POST /chat/tickets`, client `MOBILE`) and connects with it.
 * The server closes an over-age socket with `4401` after sending `{type:"reconnect"}`; this
 * client answers by minting a new ticket, which re-checks the session, roles and the per-user
 * socket cap. Reconnects use exponential backoff with jitter so a flapping server is not
 * hammered by every phone at once.
 */
import type { ChatMessage } from '@/lib/types';

export type ChatSocketStatus = 'idle' | 'connecting' | 'online' | 'offline' | 'closed';

export interface ChatEvent {
  type: string;
  channel_id?: string;
  message?: ChatMessage;
  id?: string;
  code?: string;
  user_id?: string;
  [key: string]: unknown;
}

export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code?: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

const OPEN = 1;

export interface ChatSocketOptions {
  /** REST-style base including the API prefix, e.g. `ws://host:8000/api/v1/chat/ws`. */
  url: string;
  mintTicket: () => Promise<string>;
  onEvent: (event: ChatEvent) => void;
  onStatus?: (status: ChatSocketStatus) => void;
  createSocket?: WebSocketFactory;
  baseDelayMs?: number;
  maxDelayMs?: number;
  random?: () => number;
  setTimeoutImpl?: (handler: () => void, ms: number) => unknown;
  clearTimeoutImpl?: (handle: unknown) => void;
  /** Called when a ticket could not be minted (for example while offline). */
  onTicketError?: (error: unknown) => void;
}

export class ChatSocket {
  private socket: WebSocketLike | null = null;
  private status: ChatSocketStatus = 'idle';
  private readonly subscriptions = new Set<string>();
  private attempt = 0;
  private stopped = true;
  private connecting = false;
  private timer: unknown = null;

  private readonly createSocket: WebSocketFactory;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly random: () => number;
  private readonly setTimeoutImpl: (handler: () => void, ms: number) => unknown;
  private readonly clearTimeoutImpl: (handle: unknown) => void;

  constructor(private readonly options: ChatSocketOptions) {
    this.createSocket =
      options.createSocket ??
      ((url) => new WebSocket(url) as unknown as WebSocketLike);
    this.baseDelayMs = options.baseDelayMs ?? 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 30_000;
    this.random = options.random ?? Math.random;
    this.setTimeoutImpl =
      options.setTimeoutImpl ?? ((handler, ms) => setTimeout(handler, ms));
    this.clearTimeoutImpl =
      options.clearTimeoutImpl ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  getStatus(): ChatSocketStatus {
    return this.status;
  }

  /** Connect (or reconnect) unless the socket is already connecting or live. */
  start(): void {
    this.stopped = false;
    if (this.connecting || this.status === 'online') {
      return;
    }
    void this.open();
  }

  subscribe(channelId: string): void {
    if (this.subscriptions.has(channelId)) {
      return;
    }
    this.subscriptions.add(channelId);
    this.send({ type: 'subscribe', channel_id: channelId });
  }

  unsubscribe(channelId: string): void {
    if (!this.subscriptions.delete(channelId)) {
      return;
    }
    this.send({ type: 'unsubscribe', channel_id: channelId });
  }

  /** Announce typing to the other members of a channel; best effort. */
  sendTyping(channelId: string): void {
    if (!this.subscriptions.has(channelId)) {
      return;
    }
    this.send({ type: 'typing', channel_id: channelId });
  }

  ping(): void {
    this.send({ type: 'ping' });
  }

  /** Stop for good (sign-out, app teardown). No reconnect is scheduled. */
  close(): void {
    this.stopped = true;
    this.cancelTimer();
    this.attempt = 0;
    const socket = this.socket;
    this.socket = null;
    this.connecting = false;
    if (socket) {
      socket.onopen = null;
      socket.onclose = null;
      socket.onmessage = null;
      socket.onerror = null;
      try {
        socket.close();
      } catch {
        // A socket that never opened cannot be closed; nothing to clean up.
      }
    }
    this.setStatus('closed');
  }

  private setStatus(status: ChatSocketStatus): void {
    if (this.status === status) {
      return;
    }
    this.status = status;
    this.options.onStatus?.(status);
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      this.clearTimeoutImpl(this.timer);
      this.timer = null;
    }
  }

  private async open(): Promise<void> {
    this.connecting = true;
    this.setStatus('connecting');
    let ticket: string;
    try {
      ticket = await this.options.mintTicket();
    } catch (error) {
      this.connecting = false;
      this.setStatus('offline');
      this.options.onTicketError?.(error);
      this.scheduleReconnect();
      return;
    }
    if (this.stopped) {
      this.connecting = false;
      return;
    }
    let socket: WebSocketLike;
    try {
      const separator = this.options.url.includes('?') ? '&' : '?';
      socket = this.createSocket(
        `${this.options.url}${separator}ticket=${encodeURIComponent(ticket)}`,
      );
    } catch (error) {
      this.connecting = false;
      this.setStatus('offline');
      this.options.onTicketError?.(error);
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.onopen = () => {
      this.connecting = false;
      this.attempt = 0;
      this.setStatus('online');
      // Re-subscribe after every reconnect: the server keeps subscriptions per socket.
      for (const channelId of this.subscriptions) {
        this.send({ type: 'subscribe', channel_id: channelId });
      }
    };

    socket.onmessage = (event) => {
      const parsed = parseEvent(event.data);
      if (parsed) {
        this.options.onEvent(parsed);
      }
    };

    socket.onerror = () => {
      // `onclose` always follows; the reconnect there is the single code path.
    };

    socket.onclose = () => {
      this.connecting = false;
      if (this.socket === socket) {
        this.socket = null;
      }
      if (this.stopped) {
        this.setStatus('closed');
        return;
      }
      this.setStatus('offline');
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.timer !== null) {
      return;
    }
    const exponent = Math.min(this.attempt, 5);
    const raw = this.baseDelayMs * 2 ** exponent;
    const bounded = Math.min(raw, this.maxDelayMs);
    // +/-20% jitter, deterministic when `random` is injected in tests.
    const jitter = bounded * 0.2 * (this.random() * 2 - 1);
    const delay = Math.max(250, Math.round(bounded + jitter));
    this.attempt += 1;
    this.timer = this.setTimeoutImpl(() => {
      this.timer = null;
      if (!this.stopped) {
        void this.open();
      }
    }, delay);
  }

  private send(payload: Record<string, unknown>): void {
    const socket = this.socket;
    if (!socket || socket.readyState !== OPEN) {
      return;
    }
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      // The close handler will reconnect; a failed frame is not worth a crash.
    }
  }
}

/** Parse one socket frame, ignoring anything that is not a JSON object with a type. */
export function parseEvent(data: unknown): ChatEvent | null {
  const text =
    typeof data === 'string'
      ? data
      : typeof data === 'object' && data !== null && 'toString' in data
        ? String(data)
        : null;
  if (!text) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const event = parsed as ChatEvent;
    return typeof event.type === 'string' ? event : null;
  } catch {
    return null;
  }
}
