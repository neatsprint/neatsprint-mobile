/**
 * Device push registration (FCM on Android, APNs on iOS).
 *
 * The token is registered after sign-in and refreshed on every app start, because both
 * providers rotate tokens. The bearer value lives in the OS secure store only so sign-out can
 * delete the exact registry row; it is never logged.
 */
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { api } from '@/lib/api';
import { logError, logEvent } from '@/lib/logging';
import {
  describeDeviceToken,
  type PushRegistration,
} from '@/lib/push-core';

const STORAGE_KEY = 'neatsprint.push.registration';
const ANDROID_CHANNEL = 'work';

let handlerInstalled = false;

/** Foreground presentation plus the Android channel. Safe to call more than once. */
export async function configureNotifications(): Promise<void> {
  if (!handlerInstalled) {
    handlerInstalled = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(
      ANDROID_CHANNEL,
      {
        name: 'Work updates',
        description: 'Assignments, mentions and sprint reminders.',
        // IMPORTANCE_DEFAULT (3); the enum is not re-exported by expo-notifications v58.
        importance: 3,
      } as Parameters<typeof Notifications.setNotificationChannelAsync>[1],
    );
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      return true;
    }
    if (!current.canAskAgain) {
      return false;
    }
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch (error) {
    logError('push_permission_failed', error, { reason: 'permission' });
    return false;
  }
}

function deviceName(): string {
  return Platform.OS === 'ios' ? 'iPhone' : 'Android phone';
}

interface StoredRegistration {
  id: string;
  token: string;
}

async function readStored(): Promise<StoredRegistration | null> {
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredRegistration>;
    if (typeof parsed.id !== 'string' || typeof parsed.token !== 'string') {
      return null;
    }
    return { id: parsed.id, token: parsed.token };
  } catch {
    return null;
  }
}

/**
 * Register (or refresh) this device. Returns `null` when notifications are not permitted or the
 * build cannot provide a device token, which is the normal case in Expo Go.
 */
export async function registerPushToken(): Promise<PushRegistration | null> {
  if (!(await requestNotificationPermission())) {
    logEvent('push_permission_denied', { reason: 'permission' });
    return null;
  }
  let descriptor;
  try {
    const device = await Notifications.getDevicePushTokenAsync();
    descriptor = describeDeviceToken(device, deviceName());
  } catch (error) {
    // Expo Go cannot receive remote pushes: no FCM/APNs token is issued there.
    logError('push_token_unavailable', error, { reason: 'device_token' });
    return null;
  }
  if (!descriptor) {
    logEvent('push_token_unsupported', { reason: 'platform' });
    return null;
  }
  try {
    const row = await api.post<{ id: string }>('/iam/me/push-tokens', descriptor);
    await SecureStore.setItemAsync(
      STORAGE_KEY,
      JSON.stringify({ id: row.id, token: descriptor.token }),
    );
    logEvent('push_token_registered', { count: 1 });
    return { id: row.id, ...descriptor };
  } catch (error) {
    logError('push_register_failed', error, { reason: 'register' });
    return null;
  }
}

/** Remove this device's registry row on sign-out; best effort. */
export async function unregisterPushToken(): Promise<void> {
  const stored = await readStored();
  if (!stored) {
    return;
  }
  try {
    await api.delete(`/iam/me/push-tokens/${stored.id}`);
  } catch (error) {
    logError('push_unregister_failed', error, { reason: 'unregister' });
  } finally {
    await SecureStore.deleteItemAsync(STORAGE_KEY).catch(() => undefined);
  }
}
