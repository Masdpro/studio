import { NextResponse } from 'next/server';
import { MessageError, readThread, sendMessage } from '@/lib/services/messages';
import { readJson, signedInId } from '@/lib/booking-api';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ conversationId: string }> };

const fail = (err: unknown) => {
  if (err instanceof MessageError) return NextResponse.json({ error: err.message }, { status: err.status });
  throw err;
};

/** A thread's messages; opening it marks it read. */
export async function GET(_request: Request, ctx: Ctx) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  try {
    return NextResponse.json(readThread(id, (await ctx.params).conversationId));
  } catch (err) {
    return fail(err);
  }
}

/** Replies in the thread: { body }. */
export async function POST(request: Request, ctx: Ctx) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  const body = await readJson(request);
  try {
    return NextResponse.json(await sendMessage(id, { conversationId: (await ctx.params).conversationId, body: body.body }), { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
