/** Signing in on the phone with the PIN returns the same kind of token as a full sign-in. */
import { describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { setPin } from '@/lib/services/device-pin';
import { makeUser } from './helpers';

vi.unmock('@/lib/auth');
const { POST } = await import('@/app/api/mobile/pin/session/route');
let ip = 0;
const login = (body: unknown) => POST(new Request('http://t/api/mobile/pin/session', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'fly-client-ip': `10.8.1.${++ip}` } }));

describe('PIN sign-in API', () => {
  it('gives a token for the right PIN on the right phone, and says how many tries are left otherwise', async () => {
    const id = makeUser();
    const email = db.select().from(users).where(eq(users.id, id)).get()!.email;
    await setPin(id, '4071', 'k'.repeat(40));
    const ok = await login({ email, deviceKey: 'k'.repeat(40), pin: '4071' });
    expect(ok.status).toBe(200);
    const d = await ok.json();
    expect(d.token).toBeTruthy();
    expect(d.user.id).toBe(id);
    const bad = await login({ email, deviceKey: 'k'.repeat(40), pin: '9999' });
    expect(bad.status).toBe(401);
    expect(await bad.json()).toMatchObject({ code: 'BAD_PIN', left: 4 });
    expect((await login({ email: 'nobody@x.co', deviceKey: 'k'.repeat(40), pin: '4071' })).status).toBe(401);
  });
});
