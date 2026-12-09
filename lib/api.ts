import { createApiClient, type StoredSession } from '@/lib/api-client';
import { API_BASE_URL } from '@/lib/config';
import { clearStoredSession, loadStoredSession, saveStoredSession } from '@/lib/auth-storage';

/**
 * In-memory session snapshot plus the app-wide API client.
 *
 * Tokens are only readable from here after the auth provider has hydrated and unlocked them, so
 * screens and data hooks cannot accidentally bypass the biometric gate.
 */
let current: StoredSession | null = null;
let onExpired: (() => void) | null = null;

export function getSession(): StoredSession | null {
  return current;
}

export function setSession(session: StoredSession | null): void {
  current = session;
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onExpired = handler;
}

/** Load the persisted session without unlocking it. */
export async function hydrateSession(): Promise<StoredSession | null> {
  current = await loadStoredSession();
  return current;
}

export const api = createApiClient({
  baseUrl: API_BASE_URL,
  getSession: () => current,
  saveSession: async (session) => {
    current = session;
    await saveStoredSession(session);
  },
  clearSession: async () => {
    current = null;
    await clearStoredSession();
  },
  onSessionExpired: () => onExpired?.(),
  // Surface the problem detail on the sign-in screen instead of a bare code.
  timeoutMs: 15_000,
});

export type { StoredSession };
