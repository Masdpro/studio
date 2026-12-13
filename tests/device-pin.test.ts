/** The account's 4-digit PIN: works only on phones signed in to fully, 5 tries per phone, reset with sessions. */
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { trustedDevices, users } from '@/db/schema';
import { accountHasPin, checkAccountPin, pinProblem, PIN_TRIES, setPin, signInWithPin, trustDevice } from '@/lib/services/device-pin';
import { POST as setPinApi } from '@/app/api/mobile/pin/route';
import { POST as statusApi } from '@/app/api/mobile/pin/status/route';
import { jsonRequest, makeUser, signInAs } from './helpers';

const key = (n: string) => n.repeat(40);
const emailOf = (id: string) => db.select().from(users).where(eq(users.id, id)).get()!.email;

describe('account PIN', () => {
  it('refuses easy PINs', () => {
    expect(pinProblem('12a4')).toMatch(/4 digits/);
    expect(pinProblem('1111')).toMatch(/easy/);
    expect(pinProblem('1234')).toMatch(/easy/);
    expect(pinProblem('4071')).toBeNull();
  });

  it('is one PIN for the account, usable only on phones that signed in fully', async () => {
    const id = makeUser();
    signInAs(id);
    expect(await (await statusApi(jsonRequest('POST', { deviceKey: key('a') }))).json()).toEqual({ hasPin: false });
    expect((await setPinApi(jsonRequest('POST', { deviceKey: key('a'), pin: '1234' }))).status).toBe(400);
    expect((await setPinApi(jsonRequest('POST', { deviceKey: key('a'), pin: '4071' }))).status).toBe(200);
    expect(accountHasPin(id)).toBe(true);
    expect((await signInWithPin(emailOf(id), key('a'), '4071')).id).toBe(id);
    // A second phone: not until it signs in fully once.
    await expect(signInWithPin(emailOf(id), key('b'), '4071')).rejects.toMatchObject({ code: 'NO_PIN' });
    expect(await (await statusApi(jsonRequest('POST', { deviceKey: key('b') }))).json()).toEqual({ hasPin: true });
    expect((await signInWithPin(emailOf(id), key('b'), '4071')).id).toBe(id);
    signInAs(null);
    expect((await setPinApi(jsonRequest('POST', { deviceKey: key('a'), pin: '4071' }))).status).toBe(401);
  });

  it('counts wrong tries per phone and drops only that phone after 5', async () => {
    const id = makeUser();
    await setPin(id, '5820', key('c'));
    trustDevice(id, key('d'));
    for (let i = 1; i < PIN_TRIES; i++) await expect(signInWithPin(emailOf(id), key('c'), '0000')).rejects.toMatchObject({ code: 'BAD_PIN', left: PIN_TRIES - i });
    await expect(signInWithPin(emailOf(id), key('c'), '0000')).rejects.toMatchObject({ code: 'PIN_LOCKED' });
    await expect(signInWithPin(emailOf(id), key('c'), '5820')).rejects.toMatchObject({ code: 'NO_PIN' });
    expect((await signInWithPin(emailOf(id), key('d'), '5820')).id).toBe(id);
  });

  it('a right PIN resets the count; a session reset (password change) untrusts every phone', async () => {
    const id = makeUser();
    await setPin(id, '7391', key('e'));
    await expect(signInWithPin(emailOf(id), key('e'), '0000')).rejects.toMatchObject({ code: 'BAD_PIN' });
    await signInWithPin(emailOf(id), key('e'), '7391');
    expect(db.select().from(trustedDevices).where(eq(trustedDevices.userId, id)).get()!.failed).toBe(0);
    db.update(users).set({ sessionVersion: 5 }).where(eq(users.id, id)).run();
    await expect(signInWithPin(emailOf(id), key('e'), '7391')).rejects.toMatchObject({ code: 'NO_PIN' });
  });

  it('suspended accounts can’t use it', async () => {
    const id = makeUser();
    await setPin(id, '6284', key('f'));
    db.update(users).set({ suspendedAt: new Date() }).where(eq(users.id, id)).run();
    await expect(signInWithPin(emailOf(id), key('f'), '6284')).rejects.toMatchObject({ code: 'SUSPENDED' });
  });
});

describe('changing the PIN', () => {
  it('checks the current PIN first', async () => {
    const { POST: check } = await import('@/app/api/mobile/pin/check/route');
    const id = makeUser();
    await setPin(id, '4071');
    signInAs(id);
    expect((await check(jsonRequest('POST', { pin: '9999' }))).status).toBe(400);
    expect((await check(jsonRequest('POST', { pin: '4071' }))).status).toBe(200);
  });

  it('needs the current PIN to set a new one', async () => {
    const id = makeUser();
    await setPin(id, '4071');
    signInAs(id);
    expect((await setPinApi(jsonRequest('POST', { deviceKey: key('c'), pin: '5820' }))).status).toBe(400);
    expect((await setPinApi(jsonRequest('POST', { deviceKey: key('c'), pin: '5820', currentPin: '1111' }))).status).toBe(400);
    expect((await setPinApi(jsonRequest('POST', { deviceKey: key('c'), pin: '5820', currentPin: '4071' }))).status).toBe(200);
    expect(await checkAccountPin(id, '5820')).toBe(true);
  });
});
