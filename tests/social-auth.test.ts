/** Sign in with Google / Apple: verified tokens sign in or create a customer account; anything else is refused. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { db } from '@/db';
import { users } from '@/db/schema';
import { createHash } from 'node:crypto';
import { accountForSocial, makeAppCode, socialConfig, useTestKeys, verifySocialToken } from '@/lib/social-auth';
import { makeUser } from './helpers';

vi.unmock('@/lib/auth');
const { POST: social } = await import('@/app/api/mobile/social/route');
const { POST: exchange } = await import('@/app/api/mobile/social/exchange/route');

let sign: (claims: Record<string, unknown>, opts?: { iss?: string; aud?: string }) => Promise<string>;
let ip = 0;
const post = (body: unknown) => new Request('http://test.local/api/mobile/social', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'fly-client-ip': `10.9.0.${++ip}` } });

beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = 'web-client.apps.googleusercontent.com';
  process.env.APPLE_CLIENT_IDS = 'com.cbuyapp.closebuy';
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
  const set = createLocalJWKSet({ keys: [jwk] });
  useTestKeys('google', set);
  useTestKeys('apple', set);
  sign = (claims, opts = {}) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt().setExpirationTime('5m')
      .setIssuer(opts.iss ?? 'https://accounts.google.com').setAudience(opts.aud ?? 'web-client.apps.googleusercontent.com').sign(privateKey);
});

describe('social sign-in', () => {
  it('shows the buttons that are set up', () => {
    expect(socialConfig().google).toBe('web-client.apps.googleusercontent.com');
    expect(socialConfig().apple).not.toBeNull();
  });

  it('creates a confirmed customer account from a Google token, then signs into the same one', async () => {
    const token = await sign({ email: 'Ada@Example.com', email_verified: true, name: 'Ada Obi' });
    const res = await social(post({ provider: 'google', idToken: token }));
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.created).toBe(true);
    expect(d.token).toBeTruthy();
    expect(d.user).toMatchObject({ email: 'ada@example.com', role: 'customer', name: 'Ada Obi' });
    const u = db.select().from(users).where(eq(users.email, 'ada@example.com')).get()!;
    expect(u.emailVerifiedAt).toBeTruthy();
    expect(u.approvalStatus).toBe('approved');

    const again = await (await social(post({ provider: 'google', idToken: await sign({ email: 'ada@example.com', email_verified: true }) }))).json();
    expect(again.created).toBe(false);
    expect(again.user.id).toBe(u.id);
  });

  it('signs into an existing email account and confirms its email', async () => {
    const id = makeUser();
    const email = db.select().from(users).where(eq(users.id, id)).get()!.email;
    db.update(users).set({ emailVerifiedAt: null }).where(eq(users.id, id)).run();
    const a = await accountForSocial(await verifySocialToken('google', await sign({ email, email_verified: true })));
    expect(a).toMatchObject({ id, created: false });
    expect(db.select().from(users).where(eq(users.id, id)).get()!.emailVerifiedAt).toBeTruthy();
  });

  it('accepts Apple tokens for the app, with the name the app passes', async () => {
    const token = await sign({ email: 'x1@privaterelay.appleid.com', email_verified: 'true' }, { iss: 'https://appleid.apple.com', aud: 'com.cbuyapp.closebuy' });
    const d = await (await social(post({ provider: 'apple', idToken: token, name: 'Tunde B' }))).json();
    expect(d.user).toMatchObject({ email: 'x1@privaterelay.appleid.com', name: 'Tunde B', role: 'customer' });
  });

  it('refuses unverified emails, other apps’ tokens, wrong issuers and suspended accounts', async () => {
    expect((await social(post({ provider: 'google', idToken: await sign({ email: 'n@x.com', email_verified: false }) }))).status).toBe(401);
    expect((await social(post({ provider: 'google', idToken: await sign({ email: 'n@x.com', email_verified: true }, { aud: 'someone-else' }) }))).status).toBe(401);
    expect((await social(post({ provider: 'apple', idToken: await sign({ email: 'n@x.com', email_verified: true }) }))).status).toBe(401);
    expect((await social(post({ provider: 'google', idToken: 'not-a-token' }))).status).toBe(401);
    expect((await social(post({ provider: 'facebook', idToken: 'x' }))).status).toBe(400);
    const id = makeUser();
    const email = db.select().from(users).where(eq(users.id, id)).get()!.email;
    db.update(users).set({ suspendedAt: new Date() }).where(eq(users.id, id)).run();
    expect((await social(post({ provider: 'google', idToken: await sign({ email, email_verified: true }) }))).status).toBe(403);
    expect(db.select().from(users).where(eq(users.email, 'n@x.com')).get()).toBeUndefined();
  });

  it('app browser sign-in: a code only works with the verifier it was made for', async () => {
    const u = await accountForSocial({ email: 'browser@example.com', name: 'Bola' });
    const verifier = 'v'.repeat(43);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const code = await makeAppCode(u.id, challenge, true);
    const ex = (body: unknown) => exchange(new Request('http://test.local/api/mobile/social/exchange', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'fly-client-ip': `10.9.1.${++ip}` } }));
    expect((await ex({ code, verifier: 'w'.repeat(43) })).status).toBe(401);
    expect((await ex({ code: 'nope', verifier })).status).toBe(401);
    const ok = await ex({ code, verifier });
    expect(ok.status).toBe(200);
    const d = await ok.json();
    expect(d).toMatchObject({ created: true, user: { email: 'browser@example.com', role: 'customer' } });
    expect(d.token).toBeTruthy();
    await expect(makeAppCode(u.id, 'short', false)).rejects.toThrow();
  });
});
