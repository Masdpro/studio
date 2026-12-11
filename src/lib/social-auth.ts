/**
 * Sign in with Google or Apple, on the website and in the app. Both hand us a signed ID token; we check its
 * signature against the provider's public keys, that it was issued for one of our client IDs, and that the
 * email is verified. Then we sign in the Closebuy account with that email, or create a customer account
 * (everyone starts as a customer). No password or email code is needed: the provider already confirmed
 * the email.
 *
 * Settings (all public client IDs, not secrets):
 * - GOOGLE_CLIENT_ID: the Web client ID (the website button, and the audience of tokens from the Android app).
 * - GOOGLE_CLIENT_IDS: extra accepted Google client IDs, comma-separated (e.g. the iOS client).
 * - APPLE_CLIENT_IDS: accepted Apple audiences, comma-separated: the app's bundle ID and the website's Services ID.
 * - APPLE_WEB_CLIENT_ID: the Services ID the website's Apple button uses.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { db } from '@/db';
import { users } from '@/db/schema';
import { log } from '@/lib/log';

export type SocialProvider = 'google' | 'apple';
type Role = (typeof users.$inferSelect)['role'];

const list = (...vals: (string | undefined)[]) =>
  vals.flatMap((v) => (v ?? '').split(',')).map((s) => s.trim()).filter(Boolean);

export const googleAudiences = () => list(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_IDS);
export const appleAudiences = () => list(process.env.APPLE_CLIENT_IDS, process.env.APPLE_WEB_CLIENT_ID);

/** What the sign-in screens need to show the buttons (null hides a button). */
export function socialConfig() {
  return {
    google: process.env.GOOGLE_CLIENT_ID?.trim() || null,
    apple: appleAudiences().length ? { webClientId: process.env.APPLE_WEB_CLIENT_ID?.trim() || null } : null,
  };
}

type KeySet = Parameters<typeof jwtVerify>[1];
const keys: Record<SocialProvider, KeySet> = {
  google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  apple: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
};
/** Tests only: check tokens against local keys instead of fetching Google's and Apple's. */
export function useTestKeys(provider: SocialProvider, set: KeySet) {
  keys[provider] = set;
}

export class SocialError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

export type SocialIdentity = { email: string; name: string | null };

/** Checks an ID token and returns the verified email (and name, when the provider gives one). */
export async function verifySocialToken(provider: SocialProvider, idToken: string, nameHint?: string | null): Promise<SocialIdentity> {
  if (!idToken || typeof idToken !== 'string') throw new SocialError('Sign-in did not finish. Try again.', 400);
  const audience = provider === 'google' ? googleAudiences() : appleAudiences();
  if (!audience.length) throw new SocialError(`${provider === 'google' ? 'Google' : 'Apple'} sign-in isn’t set up yet.`, 503);
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(idToken, keys[provider] as never, {
      issuer: provider === 'google' ? ['https://accounts.google.com', 'accounts.google.com'] : 'https://appleid.apple.com',
      audience,
    }));
  } catch (err) {
    log.warn('Social sign-in token rejected', { area: 'security', provider, err });
    throw new SocialError('Sign-in could not be confirmed. Try again.');
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  // Google sends a boolean; Apple sends "true"/"false" strings.
  const verified = payload.email_verified === true || payload.email_verified === 'true';
  if (!email || !verified) throw new SocialError('That account has no confirmed email address. Use another account or sign up with email.');
  const name = (typeof payload.name === 'string' && payload.name.trim()) || nameHint?.trim() || null;
  return { email, name: name ? name.slice(0, 80) : null };
}

/**
 * The Closebuy account for a verified email: the existing one (its email is marked confirmed), or a new
 * customer account. Throws for a suspended account.
 */
export async function accountForSocial(identity: SocialIdentity): Promise<{ id: string; email: string; name: string; role: Role; created: boolean }> {
  const existing = db.select().from(users).where(eq(users.email, identity.email)).get();
  if (existing) {
    if (existing.suspendedAt) throw new SocialError('This account has been suspended. Contact Closebuy support.', 403);
    if (!existing.emailVerifiedAt) db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, existing.id)).run();
    if (!existing.displayName && identity.name) db.update(users).set({ displayName: identity.name }).where(eq(users.id, existing.id)).run();
    return { id: existing.id, email: existing.email, name: existing.displayName || identity.name || existing.email, role: existing.role, created: false };
  }
  const id = randomUUID();
  // No password: an unguessable one is stored. They can set one later with "Forgot password".
  const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
  db.insert(users).values({
    id,
    email: identity.email,
    passwordHash,
    role: 'customer',
    displayName: identity.name,
    createdAt: new Date(),
    emailVerifiedAt: new Date(),
    approvalStatus: 'approved',
  }).run();
  return { id, email: identity.email, name: identity.name || identity.email, role: 'customer' as Role, created: true };
}
