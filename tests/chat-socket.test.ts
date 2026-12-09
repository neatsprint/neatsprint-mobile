import { describe, expect, it } from 'vitest';

import {
  ChatSocket,
  parseEvent,
  type ChatSocketStatus,
  type WebSocketLike,
} from '@/lib/chat-socket';

class FakeSocket implements WebSocketLike {
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code?: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  serverClose(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }

  static reset(): void {
    FakeSocket.instances = [];
  }
}

function tick(ms = 5): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function build(overrides: Partial<ConstructorParameters<typeof ChatSocket>[0]> = {}) {
  FakeSocket.reset();
  const statuses: ChatSocketStatus[] = [];
  const events: unknown[] = [];
  let ticket = 0;
  const socket = new ChatSocket({
    url: 'ws://gateway.test/api/v1/chat/ws',
    mintTicket: async () => `ticket-${++ticket}`,
    onEvent: (event) => events.push(event),
    onStatus: (status) => statuses.push(status),
    createSocket: (url) => new FakeSocket(url),
    baseDelayMs: 4,
    maxDelayMs: 20,
    random: () => 0.5,
    ...overrides,
  });
  return { socket, statuses, events };
}

describe('ChatSocket', () => {
  it('mints a ticket and connects with it', async () => {
    const { socket, statuses } = build();
    socket.start();
    await tick();

    expect(FakeSocket.instances).toHaveLength(1);
    expect(FakeSocket.instances[0]?.url).toBe(
      'ws://gateway.test/api/v1/chat/ws?ticket=ticket-1',
    );
    expect(statuses).toEqual(['connecting']);

    FakeSocket.instances[0]?.open();
    expect(statuses).toEqual(['connecting', 'online']);
  });

  it('sends subscriptions queued before the socket opened, once, on open', async () => {
    const { socket } = build();
    socket.subscribe('channel-a');
    socket.subscribe('channel-a');
    socket.start();
    await tick();
    const first = FakeSocket.instances[0]!;
    expect(first.sent).toEqual([]);

    first.open();
    expect(first.sent).toEqual([
      JSON.stringify({ type: 'subscribe', channel_id: 'channel-a' }),
    ]);

    socket.subscribe('channel-b');
    expect(first.sent).toHaveLength(2);
    socket.unsubscribe('channel-a');
    expect(first.sent).toHaveLength(3);
    expect(JSON.parse(first.sent[2] ?? '{}')).toEqual({
      type: 'unsubscribe',
      channel_id: 'channel-a',
    });
  });

  it('only sends typing for a subscribed channel', async () => {
    const { socket } = build();
    socket.start();
    await tick();
    const first = FakeSocket.instances[0]!;
    first.open();

    socket.sendTyping('channel-a');
    expect(first.sent).toHaveLength(0);

    socket.subscribe('channel-a');
    socket.sendTyping('channel-a');
    expect(JSON.parse(first.sent[1] ?? '{}')).toEqual({
      type: 'typing',
      channel_id: 'channel-a',
    });
  });

  it('reconnects with a fresh ticket and re-subscribes after a server close', async () => {
    const { socket, statuses } = build();
    socket.subscribe('channel-a');
    socket.start();
    await tick();
    const first = FakeSocket.instances[0]!;
    first.open();

    first.serverClose(4401);
    expect(statuses.at(-1)).toBe('offline');
    await tick(400);

    expect(FakeSocket.instances).toHaveLength(2);
    expect(FakeSocket.instances[1]?.url).toContain('ticket=ticket-2');
    FakeSocket.instances[1]?.open();
    expect(FakeSocket.instances[1]?.sent).toEqual([
      JSON.stringify({ type: 'subscribe', channel_id: 'channel-a' }),
    ]);
    expect(statuses.at(-1)).toBe('online');
  });

  it('retries when the ticket cannot be minted', async () => {
    let attempts = 0;
    const { socket, statuses } = build({
      mintTicket: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('offline');
        }
        return `ticket-${attempts}`;
      },
    });
    socket.start();
    await tick();
    expect(statuses.at(-1)).toBe('offline');

    await tick(400);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(FakeSocket.instances[0]?.url).toContain('ticket-2');
  });

  it('stops for good on close: no reconnect is scheduled', async () => {
    const { socket, statuses } = build();
    socket.start();
    await tick();
    FakeSocket.instances[0]?.open();

    socket.close();
    expect(statuses.at(-1)).toBe('closed');
    await tick(400);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('forwards parsed events and ignores junk frames', async () => {
    const { socket, events } = build();
    socket.start();
    await tick();
    const first = FakeSocket.instances[0]!;
    first.open();

    first.receive({ type: 'message', channel_id: 'channel-a', message: { id: 'm1' } });
    first.onmessage?.({ data: 'not json' });
    first.onmessage?.({ data: JSON.stringify(['array']) });

    expect(events).toEqual([
      { type: 'message', channel_id: 'channel-a', message: { id: 'm1' } },
    ]);
  });
});

describe('parseEvent', () => {
  it('accepts JSON objects with a type and rejects everything else', () => {
    expect(parseEvent('{"type":"pong"}')).toEqual({ type: 'pong' });
    expect(parseEvent('plain text')).toBeNull();
    expect(parseEvent('{"no":"type"}')).toBeNull();
    expect(parseEvent(undefined)).toBeNull();
  });
});
