import * as SecureStore from 'expo-secure-store';

import { createOfflineQueue, createQueueStorage } from '@/lib/queue-core';
import { newUuidv7 } from '@/lib/random';

export * from '@/lib/queue-core';

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** Device-backed queue. Every key is encrypted by the OS keystore, like the session tokens. */
export const offlineQueue = createOfflineQueue({
  newId: newUuidv7,
  storage: createQueueStorage({
    get: (key) => SecureStore.getItemAsync(key, OPTIONS),
    set: (key, value) => SecureStore.setItemAsync(key, value, OPTIONS),
    delete: (key) => SecureStore.deleteItemAsync(key, OPTIONS),
  }),
});
