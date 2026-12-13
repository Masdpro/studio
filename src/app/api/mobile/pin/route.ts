import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { accountHasPin, checkAccountPin, PinError, removePin, setPin } from '@/lib/services/device-pin';

async function me() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

/**
 * POST { pin, deviceKey, currentPin? }: sets the signed-in account's PIN (and trusts this phone for it).
 * Changing an existing PIN needs the current one too.
 */
export async function POST(request: Request) {
  const id = await me();
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { deviceKey?: unknown; pin?: unknown; currentPin?: unknown };
  try {
    if (accountHasPin(id) && !(await checkAccountPin(id, body.currentPin))) {
      return NextResponse.json({ error: 'Enter your current PIN first.', code: 'current_pin' }, { status: 400 });
    }
    await setPin(id, body.pin, body.deviceKey);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof PinError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    throw err;
  }
}

/** DELETE: turns the account PIN off. */
export async function DELETE() {
  const id = await me();
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  removePin(id);
  return NextResponse.json({ ok: true });
}
