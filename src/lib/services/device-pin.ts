import bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { accountPins, trustedDevices, users } from '@/db/schema';

/**
 * The account's 4-digit sign-in PIN. Guessing is the risk with 4 digits, so on a phone the PIN:
 * - only works on a phone where the account has signed in fully before (its secret device key is trusted),
 * - stops working on that phone after 5 wrong tries (a full sign-in there trusts it again),
 * - stops working on every phone when the account's sessions are reset (password change or reset).
 */
export const PIN_TRIES = 5;

export class PinError extends Error {
  constructor(message: string, public code: 'BAD_PIN' | 'NO_PIN' | 'PIN_LOCKED' | 'SUSPENDED' | 'WEAK_PIN' | 'BAD_DEVICE', public status = 400, public left?: number) {
    super(message);
  }
}

const keyHash = (deviceKey: string) => createHash('sha256').update(`closebuy-device:${deviceKey}`).digest('hex');

function checkDeviceKey(deviceKey: unknown): string {
  if (typeof deviceKey !== 'string' || deviceKey.length < 32 || deviceKey.length > 200) throw new PinError('This phone isn’t recognised. Sign in again.', 'BAD_DEVICE');
  return keyHash(deviceKey);
}

const sessionVersionOf = (userId: string) => db.select({ v: users.sessionVersion }).from(users).where(eq(users.id, userId)).get()?.v ?? 0;

/** 4 digits, and not one anyone would guess first (0000, 1111, 1234, 4321…). */
export function pinProblem(pin: unknown): string | null {
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return 'Your PIN must be 4 digits.';
  if (/^(\d)\1{3}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'That PIN is too easy to guess. Try another.';
  return null;
}

export function accountHasPin(userId: string): boolean {
  return !!db.select({ u: accountPins.userId }).from(accountPins).where(eq(accountPins.userId, userId)).get();
}

/** Marks this phone as one the account signed in to fully (called after password / Google / Apple sign-in). */
export function trustDevice(userId: string, deviceKey: unknown) {
  const key = checkDeviceKey(deviceKey);
  const sv = sessionVersionOf(userId);
  const row = db.select().from(trustedDevices).where(and(eq(trustedDevices.userId, userId), eq(trustedDevices.deviceKeyHash, key))).get();
  if (row) db.update(trustedDevices).set({ sessionVersion: sv, failed: 0 }).where(eq(trustedDevices.id, row.id)).run();
  else db.insert(trustedDevices).values({ id: randomUUID(), userId, deviceKeyHash: key, sessionVersion: sv, failed: 0, createdAt: new Date() }).run();
}

/** Whether the account can use its PIN on this phone / browser right now. */
export function pinWorksHere(userId: string, deviceKey: unknown): boolean {
  if (typeof deviceKey !== 'string' || !accountHasPin(userId)) return false;
  const key = checkDeviceKey(deviceKey);
  const device = db.select().from(trustedDevices).where(and(eq(trustedDevices.userId, userId), eq(trustedDevices.deviceKeyHash, key))).get();
  return !!device && device.sessionVersion === sessionVersionOf(userId);
}

/** Sets or changes the account PIN (the person is signed in). Also trusts the phone it was set on. */
export async function setPin(userId: string, pin: unknown, deviceKey?: unknown) {
  const weak = pinProblem(pin);
  if (weak) throw new PinError(weak, 'WEAK_PIN');
  const pinHash = await bcrypt.hash(pin as string, 10);
  db.insert(accountPins).values({ userId, pinHash, updatedAt: new Date() }).onConflictDoUpdate({ target: accountPins.userId, set: { pinHash, updatedAt: new Date() } }).run();
  if (deviceKey !== undefined) trustDevice(userId, deviceKey);
}

/** Whether `pin` is the account's current PIN (used before changing it). */
export async function checkAccountPin(userId: string, pin: unknown): Promise<boolean> {
  const row = db.select().from(accountPins).where(eq(accountPins.userId, userId)).get();
  return !!row && typeof pin === 'string' && (await bcrypt.compare(pin, row.pinHash));
}

export function removePin(userId: string) {
  db.delete(accountPins).where(eq(accountPins.userId, userId)).run();
}

/** Signs in with email + this phone's key + PIN. Returns the user, or throws a PinError. */
export async function signInWithPin(rawEmail: unknown, deviceKey: unknown, pin: unknown) {
  const key = checkDeviceKey(deviceKey);
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  const user = email ? db.select().from(users).where(eq(users.email, email)).get() : undefined;
  const account = user ? db.select().from(accountPins).where(eq(accountPins.userId, user.id)).get() : undefined;
  const device = user ? db.select().from(trustedDevices).where(and(eq(trustedDevices.userId, user.id), eq(trustedDevices.deviceKeyHash, key))).get() : undefined;
  const noPin = new PinError('Sign in another way on this phone first, then you can use your PIN.', 'NO_PIN', 401);
  if (!user || !account || !device) throw noPin;
  if (device.sessionVersion !== (user.sessionVersion ?? 0)) {
    db.delete(trustedDevices).where(eq(trustedDevices.id, device.id)).run();
    throw noPin;
  }
  if (typeof pin !== 'string' || !(await bcrypt.compare(pin, account.pinHash))) {
    const failed = device.failed + 1;
    if (failed >= PIN_TRIES) {
      db.delete(trustedDevices).where(eq(trustedDevices.id, device.id)).run();
      throw new PinError('Too many wrong PINs. For your safety, sign in another way on this phone.', 'PIN_LOCKED', 401);
    }
    db.update(trustedDevices).set({ failed }).where(eq(trustedDevices.id, device.id)).run();
    const left = PIN_TRIES - failed;
    throw new PinError(`Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.`, 'BAD_PIN', 401, left);
  }
  if (user.suspendedAt) throw new PinError('This account has been suspended. Contact Closebuy support.', 'SUSPENDED', 403);
  db.update(trustedDevices).set({ failed: 0, lastUsedAt: new Date() }).where(eq(trustedDevices.id, device.id)).run();
  return { id: user.id, email: user.email, name: user.displayName ?? user.email, role: user.role };
}
