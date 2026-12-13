/** Email-first sign-in: does an account use this email, and does it have a password? */
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { POST } from '@/app/api/auth/lookup/route';
import { makeUser } from './helpers';

let ip = 0;
const look = (email: unknown) => POST(new Request('http://t/api/auth/lookup', { method: 'POST', body: JSON.stringify({ email }), headers: { 'content-type': 'application/json', 'fly-client-ip': `10.7.0.${++ip}` } }));

describe('account lookup', () => {
  it('tells apart unknown emails, password accounts and Google-only accounts', async () => {
    expect(await (await look('nobody-here@example.com')).json()).toEqual({ exists: false });
    const id = makeUser();
    const email = db.select().from(users).where(eq(users.id, id)).get()!.email;
    expect(await (await look(` ${email.toUpperCase()} `)).json()).toEqual({ exists: true, hasPassword: true, hasPin: false, pinHere: false });
    db.update(users).set({ passwordSet: false }).where(eq(users.id, id)).run();
    expect(await (await look(email)).json()).toEqual({ exists: true, hasPassword: false, hasPin: false, pinHere: false });
    expect((await look('not-an-email')).status).toBe(400);
  });

  it('is rate-limited per address', async () => {
    const req = () => POST(new Request('http://t/api/auth/lookup', { method: 'POST', body: JSON.stringify({ email: 'a@b.co' }), headers: { 'fly-client-ip': '10.7.9.9' } }));
    for (let i = 0; i < 30; i++) expect((await req()).status).toBe(200);
    expect((await req()).status).toBe(429);
  });
});
