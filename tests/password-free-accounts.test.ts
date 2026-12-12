/** Accounts made with Google/Apple have no password: setting one, and deleting the account by confirming with Google. */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import bcrypt from 'bcryptjs';
import { db } from '@/db';
import { users } from '@/db/schema';
import { accountForSocial, makeConfirmCode, readConfirmCode, readAppCode, useTestKeys } from '@/lib/social-auth';
import { GET as deleteInfo, POST as deleteApi } from '@/app/api/account/delete/route';
import { GET as profileGet, PATCH as profilePatch } from '@/app/api/account/profile/route';
import { jsonRequest, makeUser, signInAs } from './helpers';

let sign: (claims: Record<string, unknown>) => Promise<string>;
let n = 0;
const newSocial = async () => accountForSocial({ email: `pf${++n}-${Date.now()}@example.com`, name: 'Pat F' });
const row = (id: string) => db.select().from(users).where(eq(users.id, id)).get()!;

beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = 'web-client.apps.googleusercontent.com';
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  useTestKeys('google', createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] }));
  sign = (claims) => new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt().setExpirationTime('5m')
    .setIssuer('https://accounts.google.com').setAudience('web-client.apps.googleusercontent.com').sign(privateKey);
});

describe('accounts without a password', () => {
  it('Google sign-up accounts have no password; email accounts do', async () => {
    const g = await newSocial();
    expect(row(g.id).passwordSet).toBe(false);
    expect(row(makeUser()).passwordSet).toBe(true);
    signInAs(g.id);
    expect((await (await profileGet()).json()).hasPassword).toBe(false);
  });

  it('can set a password without a current one, after which it is asked as usual', async () => {
    const g = await newSocial();
    signInAs(g.id);
    const res = await profilePatch(jsonRequest('PATCH', { newPassword: 'brandNewPass9' }));
    expect(res.status).toBe(200);
    const u = row(g.id);
    expect(u.passwordSet).toBe(true);
    expect(await bcrypt.compare('brandNewPass9', u.passwordHash)).toBe(true);
    expect((await profilePatch(jsonRequest('PATCH', { newPassword: 'anotherPass99' }))).status).toBe(400);
  });

  it('delete asks for Google confirmation instead of a password, and only the same Google account works', async () => {
    const g = await newSocial();
    signInAs(g.id);
    expect((await (await deleteInfo()).json()).needsPassword).toBe(false);

    const none = await deleteApi(jsonRequest('POST', {}));
    expect(none.status).toBe(400);
    expect((await none.json()).code).toBe('CONFIRM_FAILED');

    const other = await deleteApi(jsonRequest('POST', { googleIdToken: await sign({ email: 'someone@else.com', email_verified: true }) }));
    expect(other.status).toBe(400);
    expect(row(g.id).email).toBe(g.email);

    const ok = await deleteApi(jsonRequest('POST', { googleIdToken: await sign({ email: g.email, email_verified: true }) }));
    expect(ok.status).toBe(200);
  });

  it('app confirm codes work only with their verifier and never sign anyone in', async () => {
    const g = await newSocial();
    const verifier = 'c'.repeat(43);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const code = await makeConfirmCode(g.email, challenge);
    await expect(readConfirmCode(code, 'd'.repeat(43))).rejects.toThrow();
    await expect(readAppCode(code, verifier)).rejects.toThrow();
    expect(await readConfirmCode(code, verifier)).toBe(g.email);

    signInAs(g.id);
    expect((await deleteApi(jsonRequest('POST', { confirmCode: code, verifier: 'd'.repeat(43) }))).status).toBe(400);
    expect((await deleteApi(jsonRequest('POST', { confirmCode: code, verifier }))).status).toBe(200);
  });

  it('accounts with a password still need it, even with a Google confirmation', async () => {
    const id = makeUser();
    signInAs(id);
    expect((await (await deleteInfo()).json()).needsPassword).toBe(true);
    const res = await deleteApi(jsonRequest('POST', { googleIdToken: await sign({ email: row(id).email, email_verified: true }) }));
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('WRONG_PASSWORD');
  });
});
