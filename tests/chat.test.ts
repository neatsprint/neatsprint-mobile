import { describe, expect, it } from 'vitest';

import { initials, mergeMessages, tombstoneMessage, upsertMessage } from '@/lib/chat-core';
import type { ChatMessage } from '@/lib/types';

function message(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: '00000000-0000-7000-8000-000000000000',
    channel_id: '11111111-1111-7111-8111-111111111111',
    author_id: '22222222-2222-7222-8222-222222222222',
    body: 'Hello',
    mentions: [],
    edited_at: null,
    deleted: false,
    system: false,
    client_id: null,
    created_at: '2026-12-09T10:00:00+00:00',
    ...overrides,
  };
}

describe('mergeMessages', () => {
  it('orders by created_at and keeps same-millisecond messages stable by id', () => {
    const first = message({ id: 'aaaaaaaa-0000-7000-8000-000000000001', created_at: '2026-12-09T10:00:00+00:00' });
    const second = message({ id: 'aaaaaaaa-0000-7000-8000-000000000002', created_at: '2026-12-09T10:00:00+00:00' });
    const later = message({ id: 'aaaaaaaa-0000-7000-8000-000000000003', created_at: '2026-12-09T10:05:00+00:00' });

    expect(mergeMessages([later, second], [first]).map((row) => row.id)).toEqual([
      first.id,
      second.id,
      later.id,
    ]);
  });

  it('replaces a cached copy with a newer edit instead of duplicating it', () => {
    const original = message({ body: 'Helo' });
    const edited = { ...original, body: 'Hello', edited_at: '2026-12-09T10:01:00+00:00' };

    const result = mergeMessages([original], [edited]);

    expect(result).toHaveLength(1);
    expect(result[0]?.body).toBe('Hello');
    expect(result[0]?.edited_at).not.toBeNull();
  });

  it('keeps messages whose timestamps do not parse (fail open, never drop history)', () => {
    const broken = message({ id: 'aaaaaaaa-0000-7000-8000-00000000000f', created_at: 'not-a-date' });
    expect(mergeMessages([], [broken])).toHaveLength(1);
  });
});

describe('upsertMessage and tombstoneMessage', () => {
  it('appends a live message and updates an existing one', () => {
    const first = message({ id: 'aaaaaaaa-0000-7000-8000-000000000001' });
    const second = message({
      id: 'aaaaaaaa-0000-7000-8000-000000000002',
      created_at: '2026-12-09T10:00:01+00:00',
    });

    expect(upsertMessage([first], second)).toHaveLength(2);
    expect(upsertMessage([first], { ...first, body: 'Edited' })[0]?.body).toBe('Edited');
  });

  it('tombstones in place without moving the row', () => {
    const first = message({ id: 'aaaaaaaa-0000-7000-8000-000000000001' });
    const second = message({
      id: 'aaaaaaaa-0000-7000-8000-000000000002',
      created_at: '2026-12-09T10:00:01+00:00',
    });

    const result = tombstoneMessage([first, second], first.id);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: first.id, body: null, deleted: true, mentions: [] });
    expect(result[1]).toEqual(second);
  });
});

describe('initials', () => {
  it('uses the first and last name parts', () => {
    expect(initials('Olivia Owner')).toBe('OO');
    expect(initials('ada')).toBe('A');
    expect(initials(null)).toBe('?');
    expect(initials('   ')).toBe('?');
  });
});
