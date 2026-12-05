import { NextResponse } from 'next/server';
import { findThread, listConversations, MessageError, sendMessage } from '@/lib/services/messages';
import { readJson, signedInId } from '@/lib/booking-api';

export const dynamic = 'force-dynamic';

/** Everyone the signed-in account is talking to (as a customer or as a business), with unread counts. */
export async function GET(request: Request) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  // ?provider=<id> or ?booking=<id>: the existing thread for that business or booking, if any (nothing is created).
  const q = new URL(request.url).searchParams;
  if (q.get('provider') || q.get('booking')) {
    try {
      return NextResponse.json(findThread(id, { providerId: q.get('provider'), bookingId: q.get('booking') }));
    } catch (err) {
      if (err instanceof MessageError) return NextResponse.json({ error: err.message }, { status: err.status });
      throw err;
    }
  }
  const list = listConversations(id);
  return NextResponse.json({ conversations: list, unread: list.filter((c) => c.unread).length });
}

/** Starts or continues a thread: { providerId, body } from a business's page, or { bookingId, body } about a booking. */
export async function POST(request: Request) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Please sign in to send a message.' }, { status: 401 });
  const body = await readJson(request);
  try {
    return NextResponse.json(await sendMessage(id, { providerId: body.providerId, bookingId: body.bookingId, body: body.body }), { status: 201 });
  } catch (err) {
    if (err instanceof MessageError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
