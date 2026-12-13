/** Website PIN sign-in: only in a browser that signed in fully before, then an emailed code. */
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users, verificationCodes } from '@/db/schema';
import { setPin, trustDevice } from '@/lib/services/device-pin';
import { finishWebPinLogin, startWebPinLogin } from '@/lib/services/web-pin-login';
import { makeUser } from './helpers';

const browser = 'b'.repeat(64);
const emailOf = (id: string) => db.select().from(users).where(eq(users.id, id)).get()!.email;

describe('website PIN sign-in', () => {
  it('needs a trusted browser, the right PIN, then the emailed code (once)', async () => {
    const id = makeUser();
    await setPin(id, '4071');
    await expect(startWebPinLogin(emailOf(id), browser, '4071')).rejects.toMatchObject({ code: 'NO_PIN' });
    trustDevice(id, browser);
    await expect(startWebPinLogin(emailOf(id), browser, '9999')).rejects.toMatchObject({ code: 'BAD_PIN' });
    const { challenge, devCode } = await startWebPinLogin(emailOf(id), browser, '4071');
    expect(devCode).toMatch(/^\d{6}$/);
    expect(() => finishWebPinLogin(challenge, '000000' === devCode ? '111111' : '000000')).toThrow(/isn’t right/);
    expect(finishWebPinLogin(challenge, devCode!).id).toBe(id);
    expect(() => finishWebPinLogin(challenge, devCode!)).toThrow(/isn’t right/);
  });

  it('a code stops working after 5 wrong tries', async () => {
    const id = makeUser();
    await setPin(id, '5820', browser);
    const { challenge, devCode } = await startWebPinLogin(emailOf(id), browser, '5820');
    const wrong = devCode === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) expect(() => finishWebPinLogin(challenge, wrong)).toThrow();
    expect(() => finishWebPinLogin(challenge, devCode!)).toThrow(/isn’t right/);
    expect(db.select().from(verificationCodes).where(eq(verificationCodes.id, challenge)).get()!.attempts).toBe(5);
  });
});
