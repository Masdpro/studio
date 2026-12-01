import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isExpoPushToken, removePushToken, savePushToken } from '@/lib/services/push';

type Body = { token?: unknown; platform?: unknown };

async function read(request: Request): Promise<Body> {
  return (await request.json().catch(() => ({}))) as Body;
}

/** POST { token, platform } — the phone app registers itself for push notifications after sign-in. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  const { token, platform } = await read(request);
  if (!isExpoPushToken(token)) return NextResponse.json({ error: 'Invalid push token.' }, { status: 400 });
  if (platform !== 'ios' && platform !== 'android') return NextResponse.json({ error: 'Invalid platform.' }, { status: 400 });
  savePushToken(session.user.id, token, platform);
  return NextResponse.json({ ok: true });
}

/** DELETE { token } — the phone stops getting this account's notifications (on sign-out). */
export async function DELETE(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  const { token } = await read(request);
  if (!isExpoPushToken(token)) return NextResponse.json({ error: 'Invalid push token.' }, { status: 400 });
  removePushToken(session.user.id, token);
  return NextResponse.json({ ok: true });
}
