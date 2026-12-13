import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { rateLimit, tooMany } from '@/lib/rate-limit';
import { checkAccountPin } from '@/lib/services/device-pin';

/** POST { pin }: checks the signed-in account's current PIN (before changing it). 10 tries per 15 minutes. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const limited = rateLimit(`pin-check:${id}`, 10, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const { pin } = (await request.json().catch(() => ({}))) as { pin?: unknown };
  if (!(await checkAccountPin(id, pin))) return NextResponse.json({ error: 'That’s not your current PIN.', code: 'BAD_PIN' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
