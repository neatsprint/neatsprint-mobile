import { describe, expect, it } from 'vitest';

import { SESSION_KEYS, SESSION_KEY_LIST, parseSession, serialiseSession } from '@/lib/session';
import type { StoredSession } from '@/lib/api-client';

const stored: StoredSession = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 1_800_000_000_000,
  user: {
    id: 'user-1',
    email: 'member@acme-labs.com',
    full_name: 'Member Person',
    tenant_id: 'tenant-1',
    roles: ['MEMBER'],
    permissions: ['task:item:view'],
  },
};

describe('session serialisation', () => {
  it('round-trips every field', () => {
    const raw = serialiseSession(stored);
    expect(parseSession(raw)).toEqual(stored);
  });

  it('treats any missing key as signed out', () => {
    const raw = serialiseSession(stored);
    for (const key of Object.keys(raw) as (keyof typeof raw)[]) {
      expect(parseSession({ ...raw, [key]: null })).toBeNull();
    }
  });

  it('rejects a malformed expiry', () => {
    const raw = serialiseSession(stored);
    expect(parseSession({ ...raw, expiresAt: 'soon' })).toBeNull();
    expect(parseSession({ ...raw, expiresAt: '-1' })).toBeNull();
  });

  it('rejects a corrupt user payload', () => {
    const raw = serialiseSession(stored);
    expect(parseSession({ ...raw, user: '{' })).toBeNull();
    expect(parseSession({ ...raw, user: JSON.stringify({ email: 'x@y.z' }) })).toBeNull();
  });

  it('clears every key it writes', () => {
    expect(SESSION_KEY_LIST).toHaveLength(4);
    expect(new Set(SESSION_KEY_LIST).size).toBe(4);
    expect(SESSION_KEY_LIST).toEqual(
      expect.arrayContaining([
        SESSION_KEYS.accessToken,
        SESSION_KEYS.refreshToken,
        SESSION_KEYS.expiresAt,
        SESSION_KEYS.user,
      ]),
    );
  });
});
