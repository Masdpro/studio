import { NextResponse } from 'next/server';
import { readJson, signedInId } from '@/lib/booking-api';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import { customerWrites, myTicket, SupportError, unreadReplies } from '@/lib/services/support';

export const dynamic = 'force-dynamic';

/** The signed-in customer's support case with a person (or { ticket: null }), plus unread replies. */
export async function GET() {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign in to talk to our team.' }, { status: 401 });
  const unread = unreadReplies(id);
  return NextResponse.json({ ...myTicket(id), unread });
}

/** { body, transcript? }: write to the team. Opens a case (with the assistant chat as context) if none is open. */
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
