import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { ensureBrowserKey } from '@/lib/browser-key';
import { accountHasPin, trustDevice } from '@/lib/services/device-pin';

/**
 * POST: called by the website once signed in. Trusts this browser for PIN sign-in next time and says
 * whether the account has a PIN yet (if not, the website asks for one).
 */
export async function POST() {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  trustDevice(id, await ensureBrowserKey());
  return NextResponse.json({ hasPin: accountHasPin(id) });
}
