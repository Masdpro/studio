import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { PinError, setPin } from '@/lib/services/device-pin';

async function me() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

/** POST { pin }: sets or changes the account PIN from the website. */
export async function POST(request: Request) {
  const id = await me();
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { pin?: unknown };
  try {
    await setPin(id, body.pin);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof PinError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    throw err;
  }
}
