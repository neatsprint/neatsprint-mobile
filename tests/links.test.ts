import { describe, expect, it } from 'vitest';

import { hrefForNotificationLink, hrefForTarget, parseDeepLink } from '@/lib/links';

const ITEM = '3f6a1c62-4a5c-7a1e-9c2b-1d0e2f3a4b5c';
const CHANNEL = '9d8c7b6a-5f4e-7d3c-8b2a-190817263544';

describe('parseDeepLink', () => {
  it('resolves item and channel links in the custom scheme', () => {
    expect(parseDeepLink(`neatsprint://item/${ITEM}`)).toEqual({ kind: 'item', id: ITEM });
    expect(parseDeepLink(`neatsprint://channel/${CHANNEL}`)).toEqual({
      kind: 'channel',
      id: CHANNEL,
    });
    expect(parseDeepLink(`neatsprint:///item/${ITEM}`)).toEqual({ kind: 'item', id: ITEM });
    expect(parseDeepLink(`neatsprint://chat/${CHANNEL}`)).toEqual({
      kind: 'channel',
      id: CHANNEL,
    });
    expect(parseDeepLink('neatsprint://notifications')).toEqual({ kind: 'notifications' });
  });

  it('tolerates trailing slashes and query strings', () => {
    expect(parseDeepLink(`neatsprint://item/${ITEM}/?from=push`)).toEqual({
      kind: 'item',
      id: ITEM,
    });
  });

  it('reads the item out of a web backlog notification link', () => {
    expect(
      parseDeepLink(`/projects/${CHANNEL}/backlog?item=${ITEM}`),
    ).toEqual({ kind: 'item', id: ITEM });
    expect(
      parseDeepLink(`https://app.neatsprint.test/projects/${CHANNEL}/backlog?item=${ITEM}`),
    ).toEqual({ kind: 'item', id: ITEM });
  });

  it('accepts absolute item paths and the notifications page', () => {
    expect(parseDeepLink(`https://app.neatsprint.test/item/${ITEM}`)).toEqual({
      kind: 'item',
      id: ITEM,
    });
    expect(parseDeepLink('/me/notifications')).toEqual({ kind: 'notifications' });
  });

  it('fails closed on ids that are not UUIDs', () => {
    expect(parseDeepLink('neatsprint://item/123')).toEqual({ kind: 'unknown' });
    expect(parseDeepLink(`/projects/${CHANNEL}/backlog?item=abc`)).toEqual({ kind: 'unknown' });
    expect(parseDeepLink('neatsprint://item/../../etc/passwd')).toEqual({ kind: 'unknown' });
  });

  it('fails closed on unknown paths and empty input', () => {
    expect(parseDeepLink('neatsprint://settings/secret')).toEqual({ kind: 'unknown' });
    expect(parseDeepLink('https://evil.example.com/auth?token=abc')).toEqual({
      kind: 'unknown',
    });
    expect(parseDeepLink('')).toEqual({ kind: 'unknown' });
    expect(parseDeepLink(null)).toEqual({ kind: 'unknown' });
    expect(parseDeepLink('javascript:alert(1)')).toEqual({ kind: 'unknown' });
  });
});

describe('hrefForTarget', () => {
  it('maps targets onto router paths and refuses unknown ones', () => {
    expect(hrefForTarget({ kind: 'item', id: ITEM })).toBe(`/item/${ITEM}`);
    expect(hrefForTarget({ kind: 'channel', id: CHANNEL })).toBe(`/chat/${CHANNEL}`);
    expect(hrefForTarget({ kind: 'notifications' })).toBe('/notifications');
    expect(hrefForTarget({ kind: 'home' })).toBe('/(tabs)');
    expect(hrefForTarget({ kind: 'unknown' })).toBeNull();
  });

  it('routes a notification link only when it resolves to a known target', () => {
    expect(hrefForNotificationLink(`/projects/${CHANNEL}/backlog?item=${ITEM}`)).toBe(
      `/item/${ITEM}`,
    );
    expect(hrefForNotificationLink(null)).toBeNull();
    expect(hrefForNotificationLink('https://evil.example.com/')).toBeNull();
  });
});
