import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { appRouteFor } from './links';
import { useSession } from './session';
import { rememberThisPhone } from './push-token';
import { checkForChanges, refreshEverything } from './live';

/**
 * Push notifications: after sign-in the phone asks once for permission, then sends its Expo push token
 * to the server, which pushes every Closebuy notification (new orders, deliveries, bookings, payouts).
 * Tapping one opens the matching screen. On sign-out the phone is removed from the account.
 *
 * Needs the Expo project id (app.json → extra.eas.projectId) and, for Android, Firebase
 * (google-services.json); without them the app works as before and notifications arrive by email.
 */

// Show notifications even while the app is open.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

const projectId = (): string | undefined =>
  (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? (Constants as any).easConfig?.projectId;

/** Asks for permission (once; the phone remembers the answer) and returns this phone's push token. */
async function getPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice || !projectId()) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Orders and updates',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#E8603C',
    });
  }
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  return data;
}

function openFrom(response: Notifications.NotificationResponse | null, go: (to: string) => void) {
  const link = response?.notification.request.content.data?.link;
  const to = appRouteFor(typeof link === 'string' ? link : undefined) ?? '/notifications';
  go(to);
}

/** Registers the phone after sign-in and opens the right screen when a notification is tapped. */
export function PushNotifications() {
  const { user } = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getPushToken();
        if (!token || cancelled) return;
        await rememberThisPhone(token);
      } catch {
        /* no permission, no network or not set up yet: notifications still arrive by email */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (Platform.OS === 'web') return;
    // Wait a moment so the screens are ready before opening one.
    const go = (to: string) => setTimeout(() => router.push(to as never), 300);
    const once = (r: Notifications.NotificationResponse | null) => {
      if (!r || handled.current === r.notification.request.identifier) return;
      handled.current = r.notification.request.identifier;
      Notifications.clearLastNotificationResponse();
      openFrom(r, go);
    };
    // Opened the app by tapping a notification while it was closed.
    once(Notifications.getLastNotificationResponse());
    const tapped = Notifications.addNotificationResponseReceivedListener(once);
    // A notification arrived while the app is open: refresh everything on screen (an approval, an order…).
    const received = Notifications.addNotificationReceivedListener(() => {
      refreshEverything();
      checkForChanges();
    });
    return () => {
      tapped.remove();
      received.remove();
    };
  }, [router, qc]);

  return null;
}
