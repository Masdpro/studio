import { NextResponse } from 'next/server';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import { PinError, signInWithPin } from '@/lib/services/device-pin';
import { mobileSession } from '../../session/route';

/** POST { email, deviceKey, pin }: signs in on a phone that already has a PIN set (same token as a full sign-in). */
export async function POST(request: Request) {
  const limited = limitByIp(request, 'mobile-pin', 30, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; deviceKey?: unknown; pin?: unknown };
  try {
    return NextResponse.json(await mobileSession(await signInWithPin(body.email, body.deviceKey, body.pin)));
  } catch (err) {
    if (err instanceof PinError) return NextResponse.json({ error: err.message, code: err.code, left: err.left }, { status: err.status });
    throw err;
  }
}
