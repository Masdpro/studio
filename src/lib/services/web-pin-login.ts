import { createHash, randomInt, randomUUID, timingSafeEqual } from 'crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { users, verificationCodes } from '@/db/schema';
import { signInWithPin } from '@/lib/services/device-pin';
import { renderEmail } from '@/lib/email-template';
import { sendEmail } from '@/lib/notify';

/**
 * Website sign-in with the account PIN, on a browser that has signed in fully (password or Google) before:
 * the PIN, then a 6-digit code emailed to the account. Wrong PINs count against that browser like a phone
 * (5 and it needs the password again). A code lasts 10 minutes and allows 5 tries.
 */
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_TRIES = 5;

export class WebPinError extends Error {
  constructor(message: string, public code: 'BAD_CODE' | 'SUSPENDED', public status = 400) {
    super(message);
  }
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Step 1: checks the PIN on this browser and emails a sign-in code. Throws PinError for a PIN problem. */
export async function startWebPinLogin(rawEmail: unknown, deviceKey: unknown, pin: unknown): Promise<{ challenge: string; devCode?: string }> {
  const checked = await signInWithPin(rawEmail, deviceKey, pin);
  const user = db.select().from(users).where(eq(users.id, checked.id)).get()!;

  // One live code per account: a new one replaces the last.
  db.delete(verificationCodes).where(and(eq(verificationCodes.userId, user.id), eq(verificationCodes.channel, 'login'))).run();
  const challenge = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  db.insert(verificationCodes)
    .values({ id: challenge, userId: user.id, channel: 'login', target: user.email, codeHash: sha256(code), attempts: 0, expiresAt: new Date(Date.now() + CODE_TTL_MS), createdAt: new Date() })
    .run();
  await sendEmail(
    user.email,
    `${code} is your Closebuy sign-in code`,
    renderEmail({
      greetingName: user.displayName,
      intro: ['Here is the code to finish signing in to Closebuy on the website.'],
      code,
      codeNote: 'The code expires in 10 minutes.',
      outro: ['Didn’t try to sign in? Someone may know your PIN: change it in your account. Never share this code with anyone.'],
    }),
  );
  return { challenge, ...(process.env.NODE_ENV !== 'production' ? { devCode: code } : {}) };
}

/** Step 2: the emailed code for this attempt. Returns the user to sign in. */
export function finishWebPinLogin(challenge: unknown, code: unknown) {
  const bad = new WebPinError('That code isn’t right or has expired. Check the latest email.', 'BAD_CODE', 401);
  if (typeof challenge !== 'string' || typeof code !== 'string') throw bad;
  const row = db.select().from(verificationCodes).where(and(eq(verificationCodes.id, challenge), eq(verificationCodes.channel, 'login'))).get();
  if (!row || row.expiresAt.getTime() < Date.now() || row.attempts >= CODE_TRIES) throw bad;
  if (!same(row.codeHash, sha256(code.trim()))) {
    db.update(verificationCodes).set({ attempts: row.attempts + 1 }).where(eq(verificationCodes.id, row.id)).run();
    throw bad;
  }
  db.delete(verificationCodes).where(eq(verificationCodes.id, row.id)).run();
  const user = db.select().from(users).where(eq(users.id, row.userId)).get();
  if (!user || user.suspendedAt) throw new WebPinError('This account has been suspended. Contact Closebuy support.', 'SUSPENDED', 403);
  return { id: user.id, email: user.email, name: user.displayName ?? user.email, role: user.role };
}
