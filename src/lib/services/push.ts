import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { pushTokens } from '@/db/schema';
import { log } from '@/lib/log';

/**
 * Push notifications to the Closebuy phone app, sent through Expo's push service (which passes them
 * on to Google for Android and Apple for iPhone). The app sends its Expo push token after sign-in.
 *
 * Optional: EXPO_ACCESS_TOKEN (only needed if "enhanced push security" is turned on in Expo).
 * PUSH_NOTIFICATIONS=off turns sending off.
 */

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const TOKEN_RE = /^Expo(nent)?PushToken\[[\w-]{10,200}\]$/;
/** A phone signed in to more than this many accounts is unusual; keep the newest. */
const MAX_TOKENS_PER_USER = 10;

export const isExpoPushToken = (t: unknown): t is string => typeof t === 'string' && TOKEN_RE.test(t);

/** Remembers this phone for this account. A token moves to the new account if someone else signs in on the phone. */
export function savePushToken(userId: string, token: string, platform: 'ios' | 'android'): void {
  const now = new Date();
  db.insert(pushTokens)
    .values({ token, userId, platform, createdAt: now, lastSeenAt: now })
    .onConflictDoUpdate({ target: pushTokens.token, set: { userId, platform, lastSeenAt: now } })
    .run();
  const mine = db.select({ token: pushTokens.token, seen: pushTokens.lastSeenAt }).from(pushTokens).where(eq(pushTokens.userId, userId)).all();
  if (mine.length > MAX_TOKENS_PER_USER) {
    const old = mine.sort((a, b) => b.seen.getTime() - a.seen.getTime()).slice(MAX_TOKENS_PER_USER).map((r) => r.token);
    db.delete(pushTokens).where(inArray(pushTokens.token, old)).run();
  }
}

/** Forgets this phone (on sign-out). Only the account it belongs to can remove it. */
export function removePushToken(userId: string, token: string): void {
  db.delete(pushTokens).where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId))).run();
}

export function hasPushDevice(userId: string): boolean {
  return !!db.select({ t: pushTokens.token }).from(pushTokens).where(eq(pushTokens.userId, userId)).get();
}

type Ticket = { status: 'ok' | 'error'; message?: string; details?: { error?: string } };

/**
 * Sends one notification to every phone signed in to this account. Never throws and never slows the
 * request that raised it. Phones that have uninstalled the app are forgotten.
 */
export async function pushNotification(userId: string, message: string, link?: string): Promise<void> {
  if (process.env.PUSH_NOTIFICATIONS === 'off' || (process.env.NODE_ENV === 'test' && !process.env.PUSH_IN_TESTS)) return;
  try {
    const tokens = db.select({ token: pushTokens.token }).from(pushTokens).where(eq(pushTokens.userId, userId)).all().map((r) => r.token);
    if (!tokens.length) return;
    const messages = tokens.map((to) => ({
      to,
      title: 'Closebuy',
      body: message.length > 240 ? `${message.slice(0, 237).trimEnd()}…` : message,
      data: { link: link ?? '/notifications' },
      sound: 'default',
      channelId: 'default',
      priority: 'high',
    }));
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    const res = await fetch(EXPO_PUSH_URL, { method: 'POST', headers, body: JSON.stringify(messages), signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      log.warn('Push notification failed', { area: 'push', status: res.status, response: (await res.text()).slice(0, 300) });
      return;
    }
    const { data } = (await res.json()) as { data?: Ticket[] };
    const gone: string[] = [];
    (data ?? []).forEach((t, i) => {
      if (t.status !== 'error') return;
      if (t.details?.error === 'DeviceNotRegistered') gone.push(tokens[i]);
      else log.warn('Push notification not sent', { area: 'push', error: t.details?.error, message: t.message });
    });
    if (gone.length) db.delete(pushTokens).where(inArray(pushTokens.token, gone)).run();
  } catch (err) {
    log.warn('Could not send push notification', { area: 'push', err });
  }
}
