import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { PinError, removePin, setPin } from '@/lib/services/device-pin';

async function me() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

/** POST { pin, deviceKey }: sets or changes the signed-in account's PIN (and trusts this phone for it). */
export async function POST(request: Request) {
  const id = await me();
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { deviceKey?: unknown; pin?: unknown };
  try {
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
