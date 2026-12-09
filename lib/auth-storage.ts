import * as SecureStore from 'expo-secure-store';

import type { StoredSession } from '@/lib/api-client';
import { SESSION_KEY_LIST, SESSION_KEYS, parseSession, serialiseSession } from '@/lib/session';

/**
 * Tokens live in the OS secure store (iOS Keychain / Android Keystore), never AsyncStorage and
 * never a file. `WHEN_UNLOCKED_THIS_DEVICE_ONLY` keeps them out of iCloud/device backups.
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export async function loadStoredSession(): Promise<StoredSession | null> {
  const [accessToken, refreshToken, expiresAt, user] = await Promise.all([
    SecureStore.getItemAsync(SESSION_KEYS.accessToken, OPTIONS),
    SecureStore.getItemAsync(SESSION_KEYS.refreshToken, OPTIONS),
    SecureStore.getItemAsync(SESSION_KEYS.expiresAt, OPTIONS),
    SecureStore.getItemAsync(SESSION_KEYS.user, OPTIONS),
  ]);
  return parseSession({ accessToken, refreshToken, expiresAt, user });
}

export async function saveStoredSession(session: StoredSession): Promise<void> {
  const raw = serialiseSession(session);
  await Promise.all([
    SecureStore.setItemAsync(SESSION_KEYS.accessToken, raw.accessToken ?? '', OPTIONS),
    SecureStore.setItemAsync(SESSION_KEYS.refreshToken, raw.refreshToken ?? '', OPTIONS),
    SecureStore.setItemAsync(SESSION_KEYS.expiresAt, raw.expiresAt ?? '', OPTIONS),
    SecureStore.setItemAsync(SESSION_KEYS.user, raw.user ?? '', OPTIONS),
  ]);
}

/** Wipe every session key. Used on sign-out, on revocation and before a new sign-in. */
export async function clearStoredSession(): Promise<void> {
  await Promise.all(
    SESSION_KEY_LIST.map((key) => SecureStore.deleteItemAsync(key, OPTIONS)),
  );
}
