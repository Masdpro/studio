import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import { readAppCode, SocialError } from '@/lib/social-auth';
import { mobileSession } from '../../session/route';

/** POST { code, verifier }: the app swaps the code from the browser sign-in for its sign-in token. */
export async function POST(request: Request) {
  const limited = limitByIp(request, 'mobile-social-exchange', 30, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const body = (await request.json().catch(() => ({}))) as { code?: string; verifier?: string };
  try {
    const { userId, created } = await readAppCode(String(body.code ?? ''), String(body.verifier ?? ''));
    const u = db.select().from(users).where(eq(users.id, userId)).get();
    if (!u) throw new SocialError('Account not found.', 404);
    if (u.suspendedAt) throw new SocialError('This account has been suspended. Contact Closebuy support.', 403);
    return NextResponse.json({ ...(await mobileSession({ id: u.id, email: u.email, name: u.displayName ?? u.email, role: u.role })), created });
  } catch (err) {
    if (err instanceof SocialError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
