/**
 * Pure push-notification helpers (no Expo native imports, so Node tests can use them).
 *
 * FCM/APNs are the delivery channels (API_SPEC §3.7): the phone registers the **device token**
 * from the OS, never an Expo push token, so no additional push vendor sits in the data path.
 */
import type { DeepLinkTarget } from '@/lib/links';
import { parseDeepLink } from '@/lib/links';

export type PushProvider = 'FCM' | 'APNS';

export interface DevicePushToken {
  type: string;
  data: string;
}

export interface PushDescriptor {
  token: string;
  provider: PushProvider;
  platform: 'ANDROID' | 'IOS';
  device_name: string;
}

export interface PushRegistration extends PushDescriptor {
  id: string;
}

/** Map an OS device token onto the registry's `provider`/`platform` pair. */
export function describeDeviceToken(
  device: DevicePushToken | null | undefined,
  deviceName: string,
): PushDescriptor | null {
  if (!device || typeof device.data !== 'string' || device.data.length < 16) {
    return null;
  }
  if (device.type === 'android') {
    return {
      token: device.data,
      provider: 'FCM',
      platform: 'ANDROID',
      device_name: deviceName.slice(0, 120),
    };
  }
  if (device.type === 'ios') {
    return {
      token: device.data,
      provider: 'APNS',
      platform: 'IOS',
      device_name: deviceName.slice(0, 120),
    };
  }
  return null;
}

/** The server sends `{ link }` in the data payload; anything else falls back to the list. */
export function targetFromPushData(data: unknown): DeepLinkTarget {
  if (typeof data !== 'object' || data === null) {
    return { kind: 'notifications' };
  }
  const record = data as Record<string, unknown>;
  const link = typeof record.link === 'string' ? record.link : null;
  const target = parseDeepLink(link);
  return target.kind === 'unknown' ? { kind: 'notifications' } : target;
}
