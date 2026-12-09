import { describe, expect, it } from 'vitest';

import { describeDeviceToken, targetFromPushData } from '@/lib/push-core';

describe('describeDeviceToken', () => {
  it('maps Android tokens to FCM and iOS tokens to APNs', () => {
    expect(describeDeviceToken({ type: 'android', data: 'fcm-token-value-123456' }, 'Pixel')).toEqual({
      token: 'fcm-token-value-123456',
      provider: 'FCM',
      platform: 'ANDROID',
      device_name: 'Pixel',
    });
    expect(describeDeviceToken({ type: 'ios', data: 'apns-token-value-123456' }, 'iPhone')).toEqual({
      token: 'apns-token-value-123456',
      provider: 'APNS',
      platform: 'IOS',
      device_name: 'iPhone',
    });
  });

  it('rejects missing, short or web tokens', () => {
    expect(describeDeviceToken(null, 'Pixel')).toBeNull();
    expect(describeDeviceToken({ type: 'android', data: 'short' }, 'Pixel')).toBeNull();
    expect(describeDeviceToken({ type: 'web', data: 'web-token-value-123456' }, 'Browser')).toBeNull();
  });

  it('caps the device name at the registry limit', () => {
    const descriptor = describeDeviceToken(
      { type: 'android', data: 'fcm-token-value-123456' },
      'x'.repeat(200),
    );
    expect(descriptor?.device_name).toHaveLength(120);
  });
});

describe('targetFromPushData', () => {
  const item = '3f6a1c62-4a5c-7a1e-9c2b-1d0e2f3a4b5c';

  it('routes a known link to its screen', () => {
    expect(targetFromPushData({ link: `neatsprint://item/${item}` })).toEqual({
      kind: 'item',
      id: item,
    });
  });

  it('falls back to the notification list for missing or unknown links', () => {
    expect(targetFromPushData(undefined)).toEqual({ kind: 'notifications' });
    expect(targetFromPushData({})).toEqual({ kind: 'notifications' });
    expect(targetFromPushData({ link: 'neatsprint://nope' })).toEqual({ kind: 'notifications' });
    expect(targetFromPushData({ link: 42 })).toEqual({ kind: 'notifications' });
  });
});
