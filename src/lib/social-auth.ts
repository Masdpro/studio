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
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTPayload } from 'jose';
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
export async function verifySocialToken(provider: SocialProvider, idToken: string, nameHint?: string | null, opts: { maxAgeSeconds?: number } = {}): Promise<SocialIdentity> {
  if (!idToken || typeof idToken !== 'string') throw new SocialError('Sign-in did not finish. Try again.', 400);
  const audience = provider === 'google' ? googleAudiences() : appleAudiences();
  if (!audience.length) throw new SocialError(`${provider === 'google' ? 'Google' : 'Apple'} sign-in isn’t set up yet.`, 503);
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(idToken, keys[provider] as never, {
      issuer: provider === 'google' ? ['https://accounts.google.com', 'accounts.google.com'] : 'https://appleid.apple.com',
      audience,
      ...(opts.maxAgeSeconds ? { maxTokenAge: opts.maxAgeSeconds } : {}),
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
    passwordSet: false,
  }).run();
  return { id, email: identity.email, name: identity.name || identity.email, role: 'customer' as Role, created: true };
}

/*
 * Sign-in from the phone app through the browser: the app opens cbuyapp.com/auth/app with a PKCE-style
 * challenge; the page signs in with Google and sends the browser back to the app (closebuy://auth) with a
 * short-lived code; the app swaps the code plus its secret verifier for its sign-in token. No Google SDK
 * in the app, and a code caught by anyone else is useless without the verifier.
 */
const APP_CODE_SECONDS = 180;
const appCodeKey = () => new TextEncoder().encode(`app-code:${process.env.NEXTAUTH_SECRET ?? ''}`);
export const APP_REDIRECT = 'closebuy://auth';
/** Holds the app's challenge between /auth/app and Google's post back (SameSite=None: Google posts cross-site). */
export const APP_STATE_COOKIE = 'cb-app-signin';

/** A code the app can exchange (with its verifier) for a sign-in token. */
export async function makeAppCode(userId: string, challenge: string, created: boolean): Promise<string> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) throw new SocialError('Sign-in link is not valid. Start again from the app.', 400);
  return new SignJWT({ ch: challenge, created }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
    .setIssuedAt().setExpirationTime(`${APP_CODE_SECONDS}s`).setAudience('closebuy-app-code').sign(appCodeKey());
}

/** The user behind a code, if it is fresh and the verifier matches the challenge it was made for. */
export async function readAppCode(code: string, verifier: string): Promise<{ userId: string; created: boolean }> {
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(code, appCodeKey(), { audience: 'closebuy-app-code' }));
  } catch {
    throw new SocialError('This sign-in has expired. Try again.');
  }
  const expected = createHash('sha256').update(String(verifier)).digest('base64url');
  if (!payload.sub || payload.ch !== expected) throw new SocialError('Sign-in could not be confirmed. Try again.');
  return { userId: payload.sub, created: payload.created === true };
}

/*
 * Confirming it's you with Google (before deleting an account that signs in with Google and has no password).
 * The sign-in must be fresh; the app gets a code bound to its verifier, like sign-in, but the code only says
 * which email Google confirmed. It never signs anyone in.
 */
export const CONFIRM_MAX_AGE_SECONDS = 600;
const confirmKey = () => new TextEncoder().encode(`app-confirm:${process.env.NEXTAUTH_SECRET ?? ''}`);

export async function makeConfirmCode(email: string, challenge: string): Promise<string> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) throw new SocialError('This link is not valid. Start again from the app.', 400);
  return new SignJWT({ ch: challenge, email }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt()
    .setExpirationTime(`${APP_CODE_SECONDS}s`).setAudience('closebuy-app-confirm').sign(confirmKey());
}

export async function readConfirmCode(code: string, verifier: string): Promise<string> {
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(code, confirmKey(), { audience: 'closebuy-app-confirm' }));
  } catch {
    throw new SocialError('This confirmation has expired. Try again.');
  }
  const expected = createHash('sha256').update(String(verifier)).digest('base64url');
  if (payload.ch !== expected || typeof payload.email !== 'string') throw new SocialError('Could not confirm it’s you. Try again.');
  return payload.email;
}

/**
 * The email a fresh Google/Apple confirmation proves: a Google or Apple ID token (website, iPhone), or a code
 * from the app's browser confirmation plus its verifier. Null when none was given.
 */
export async function confirmedEmail(input: { googleIdToken?: unknown; appleIdToken?: unknown; confirmCode?: unknown; verifier?: unknown }): Promise<string | null> {
  if (typeof input.googleIdToken === 'string' && input.googleIdToken) return (await verifySocialToken('google', input.googleIdToken, null, { maxAgeSeconds: CONFIRM_MAX_AGE_SECONDS })).email;
  if (typeof input.appleIdToken === 'string' && input.appleIdToken) return (await verifySocialToken('apple', input.appleIdToken, null, { maxAgeSeconds: CONFIRM_MAX_AGE_SECONDS })).email;
  if (typeof input.confirmCode === 'string' && input.confirmCode) return readConfirmCode(input.confirmCode, String(input.verifier ?? ''));
  return null;
}
