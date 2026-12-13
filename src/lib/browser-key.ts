import { randomBytes } from 'crypto';
import { cookies } from 'next/headers';

/**
 * The website's equivalent of a phone's device key: a random secret in a long-lived, http-only cookie.
 * The PIN only works in a browser whose key the account has trusted (after a password or Google sign-in).
 */
const NAME = 'cb-device';
const YEAR = 365 * 24 * 60 * 60;

export async function browserKey(): Promise<string | null> {
  const v = (await cookies()).get(NAME)?.value;
  return v && /^[a-f0-9]{64}$/.test(v) ? v : null;
}

/** The key for this browser, made (and stored in the cookie) if it has none yet. */
export async function ensureBrowserKey(): Promise<string> {
  const existing = await browserKey();
  if (existing) return existing;
  const key = randomBytes(32).toString('hex');
  (await cookies()).set(NAME, key, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: YEAR });
  return key;
}
