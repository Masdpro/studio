import { NextResponse } from 'next/server';
import { browserKey } from '@/lib/browser-key';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import { PinError } from '@/lib/services/device-pin';
import { startWebPinLogin } from '@/lib/services/web-pin-login';

/**
 * POST { email, pin }: website sign-in step 1, in a browser that has signed in fully before. Right PIN → a
 * 6-digit code is emailed; returns the attempt id for step 2 (the 'pin-code' sign-in).
 */
export async function POST(request: Request) {
  const limited = limitByIp(request, 'web-pin', 20, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; pin?: unknown };
  const key = await browserKey();
  try {
    if (!key) throw new PinError('Sign in with your password on this browser first, then you can use your PIN.', 'NO_PIN', 401);
    return NextResponse.json(await startWebPinLogin(body.email, key, body.pin));
  } catch (err) {
    if (err instanceof PinError) return NextResponse.json({ error: err.message, code: err.code, left: err.left }, { status: err.status });
    throw err;
  }
}
