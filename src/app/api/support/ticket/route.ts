import { NextResponse } from 'next/server';
import { readJson, signedInId } from '@/lib/booking-api';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import { customerWrites, myCases, myTicket, SupportError } from '@/lib/services/support';

export const dynamic = 'force-dynamic';

/**
 * The signed-in customer's support chats.
 * - `?list=1`: every chat for the chat list, with unread counts (nothing marked read).
 * - `?t=<id>`: that chat with its history; otherwise the open chat, or { ticket: null } for a new one.
 *   Both mark the team's lines read.
 */
export async function GET(request: Request) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign in to talk to our team.' }, { status: 401 });
  const q = new URL(request.url).searchParams;
  if (q.get('list') || q.get('peek')) {
    const cases = myCases(id);
    return NextResponse.json({ cases, unread: cases.reduce((n, c) => n + c.unread, 0) });
  }
  try {
    return NextResponse.json(myTicket(id, q.get('t')));
  } catch (err) {
    if (err instanceof SupportError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}

/** { body, ticketId? }: write to the team, in the open chat or a new one. A closed chat can't be written in (409). */
export async function POST(request: Request) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign in to talk to our team.' }, { status: 401 });
  const limited = limitByIp(request, 'support-ticket', 20, 60_000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  try {
    return NextResponse.json(await customerWrites(id, await readJson(request)), { status: 201 });
  } catch (err) {
    if (err instanceof SupportError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
