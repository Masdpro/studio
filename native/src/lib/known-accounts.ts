import { storage } from './storage';

/**
 * The accounts used on this phone (like Instagram's "saved login info"): only the email, name and how they
 * sign in — never a password or a session. The first screen offers them, so signing back in is one tap and a
 * password, and Account offers them to switch between.
 */
export type KnownAccount = { email: string; name: string; method: 'password' | 'google' | 'apple'; lastUsed: number; hasPin?: boolean };

const KEY = 'closebuy.accounts';
const MAX = 5;

export async function knownAccounts(): Promise<KnownAccount[]> {
  try {
    const list = JSON.parse((await storage.get(KEY)) ?? '[]');
    return Array.isArray(list) ? (list as KnownAccount[]).sort((a, b) => b.lastUsed - a.lastUsed) : [];
  } catch {
    return [];
  }
}

/** Puts the account first (most recently used); `method` left out keeps the one already saved. */
export async function rememberAccount(a: { email: string; name: string; method?: KnownAccount['method'] }) {
  const email = a.email.trim().toLowerCase();
  const all = await knownAccounts();
  const before = all.find((x) => x.email === email);
  const rest = all.filter((x) => x.email !== email);
  const next: KnownAccount = { ...before, name: a.name, email, method: a.method ?? before?.method ?? 'password', lastUsed: Date.now() };
  await storage.set(KEY, JSON.stringify([next, ...rest].slice(0, MAX)));
}

/** Notes whether the account has a PIN on this phone (shown as the PIN pad on the first screen). */
export async function setAccountPin(email: string, hasPin: boolean) {
  const all = await knownAccounts();
  await storage.set(KEY, JSON.stringify(all.map((x) => (x.email === email.trim().toLowerCase() ? { ...x, hasPin } : x))));
}

export async function forgetAccount(email: string) {
  const rest = (await knownAccounts()).filter((x) => x.email !== email.trim().toLowerCase());
  await storage.set(KEY, JSON.stringify(rest));
}

/** "Sola Oyekola" → "SO"; falls back to the email's first letter. */
export function initials(a: Pick<KnownAccount, 'name' | 'email'>) {
  const parts = (a.name || '').trim().split(/\s+/).filter(Boolean);
  const s = parts.length ? parts.slice(0, 2).map((p) => p[0]).join('') : a.email[0];
  return (s || '?').toUpperCase();
}
