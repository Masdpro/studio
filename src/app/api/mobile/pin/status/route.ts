import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { accountHasPin, PinError, trustDevice } from '@/lib/services/device-pin';

/**
 * POST { deviceKey }: called by the app right after a full sign-in (password, Google, Apple). Trusts this
 * phone for PIN sign-in and says whether the account has a PIN yet. The key goes in the body, not the URL.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { deviceKey?: unknown };
  try {
    trustDevice(id, body.deviceKey);
    return NextResponse.json({ hasPin: accountHasPin(id) });
  } catch (err) {
    if (err instanceof PinError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    throw err;
  }
}
