import * as Notifications from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { hrefForTarget } from '@/lib/links';
import { configureNotifications, registerPushToken } from '@/lib/push';
import { targetFromPushData } from '@/lib/push-core';

import { useAuth } from '@/providers/auth';

/**
 * Push lifecycle: install the foreground handler, route taps, and register the device token
 * whenever the user is signed in. A tap while the app is locked is ignored on purpose - the
 * user unlocks first, then navigates from the notification list.
 */
export function usePushNotifications(): void {
  const { state } = useAuth();
  const router = useRouter();
  const coldStartHandled = useRef(false);

  useEffect(() => {
    void configureNotifications();

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (state !== 'signedIn') {
        return;
      }
      const target = targetFromPushData(response.notification.request.content.data);
      const href = hrefForTarget(target);
      if (href) {
        router.push(href as Href);
      }
    });
    return () => subscription.remove();
  }, [router, state]);

  useEffect(() => {
    if (state !== 'signedIn') {
      return;
    }
    void registerPushToken();
    if (coldStartHandled.current) {
      return;
    }
    coldStartHandled.current = true;
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response) {
          return;
        }
        const target = targetFromPushData(response.notification.request.content.data);
        const href = hrefForTarget(target);
        if (href) {
          router.push(href as Href);
        }
      })
      .catch(() => undefined);
  }, [router, state]);
}
