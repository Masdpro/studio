import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { AccountDeletionError, deleteAccount, deletionBlockers } from '@/lib/services/account-deletion';
import { rateLimit, tooMany } from '@/lib/rate-limit';
import { confirmedEmail, SocialError } from '@/lib/social-auth';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';

/**
 * GET: what (if anything) still has to be finished before the signed-in account can be deleted, and whether
 * the password is asked (not for Google/Apple sign-up accounts that never set one).
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const u = db.select({ passwordSet: users.passwordSet }).from(users).where(eq(users.id, id)).get();
  return NextResponse.json({ blockers: deletionBlockers(id), needsPassword: u?.passwordSet ?? true });
}

/**
 * POST { password }: permanently deletes the signed-in account. Accounts made with Google/Apple without a
 * password confirm with Google instead: { googleIdToken } (website) or { confirmCode, verifier } (app).
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const limited = rateLimit(`account-delete:${id}`, 5, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const body = (await request.json().catch(() => ({}))) as { password?: string; googleIdToken?: string; appleIdToken?: string; confirmCode?: string; verifier?: string };
  try {
    const email = await confirmedEmail(body);
    return NextResponse.json(await deleteAccount(id, String(body.password ?? ''), new Date(), email));
  } catch (err) {
    if (err instanceof SocialError) return NextResponse.json({ error: err.message, code: 'CONFIRM_FAILED' }, { status: 400 });
    if (err instanceof AccountDeletionError) {
      const status = err.code === 'WRONG_PASSWORD' || err.code === 'CONFIRM_FAILED' ? 400 : err.code === 'NOT_FOUND' ? 404 : 409;
      return NextResponse.json({ error: err.message, code: err.code, reasons: err.reasons }, { status });
    }
    throw err;
  }
}
