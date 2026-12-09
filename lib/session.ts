import type { StoredSession } from '@/lib/api-client';
import type { SessionUser } from '@/lib/types';

/** SecureStore keys. One key per value so a partial write cannot corrupt the others. */
export const SESSION_KEYS = {
  accessToken: 'neatsprint.access_token',
  refreshToken: 'neatsprint.refresh_token',
  expiresAt: 'neatsprint.expires_at',
  user: 'neatsprint.user',
} as const;

export const SESSION_KEY_LIST: string[] = Object.values(SESSION_KEYS);

export interface RawSession {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
  user: string | null;
}

function isSessionUser(value: unknown): value is SessionUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === 'string' &&
    typeof user.email === 'string' &&
    typeof user.full_name === 'string' &&
    typeof user.tenant_id === 'string' &&
    Array.isArray(user.roles) &&
    Array.isArray(user.permissions)
  );
}

/** Rebuild a session from stored strings; returns null for anything incomplete or malformed. */
export function parseSession(raw: RawSession): StoredSession | null {
  const { accessToken, refreshToken, expiresAt, user } = raw;
  if (!accessToken || !refreshToken || !expiresAt || !user) {
    return null;
  }
  const expiry = Number(expiresAt);
  if (!Number.isFinite(expiry) || expiry <= 0) {
    return null;
  }
  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(user) as unknown;
  } catch {
    return null;
  }
  if (!isSessionUser(parsedUser)) {
    return null;
  }
  return { accessToken, refreshToken, expiresAt: expiry, user: parsedUser };
}

export function serialiseSession(session: StoredSession): RawSession {
  return {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresAt: String(session.expiresAt),
    user: JSON.stringify(session.user),
  };
}
