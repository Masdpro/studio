import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { accountHasPin, pinWorksHere } from '@/lib/services/device-pin';
import { browserKey } from '@/lib/browser-key';
import { clientIp, rateLimit, tooMany } from '@/lib/rate-limit';

/**
 * POST { email }: the first step of email-first sign-in (as Google, Microsoft and most big apps do it):
 * whether a Closebuy account uses this email, and if it has a password or signs in with Google/Apple only.
 * Says nothing else about the account, and is rate-limited per address so it can't be used to sweep emails.
 */
export async function POST(request: Request) {
  const limited = rateLimit(`auth-lookup:${clientIp(request)}`, 30, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const { email } = (await request.json().catch(() => ({}))) as { email?: unknown };
  const clean = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  const u = db.select({ id: users.id, passwordSet: users.passwordSet }).from(users).where(eq(users.email, clean)).get();
  if (!u) return NextResponse.json({ exists: false });
  // pinHere: the website can offer PIN sign-in (this browser signed in fully before). The app has its own key.
  const key = await browserKey().catch(() => null);
  return NextResponse.json({ exists: true, hasPassword: u.passwordSet, hasPin: accountHasPin(u.id), pinHere: key ? pinWorksHere(u.id, key) : false });
}
