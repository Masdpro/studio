import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getBookingReview, ReviewError, submitBookingReview } from '@/lib/services/reviews';

type Ctx = { params: Promise<{ bookingId: string }> };

const fail = (err: unknown) => {
  if (err instanceof ReviewError) return NextResponse.json({ error: err.message }, { status: err.status });
  throw err;
};

/** GET — whether this booking can be reviewed, and the review already left (the booking's customer only). */
export async function GET(_req: Request, ctx: Ctx) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  try {
    return NextResponse.json(getBookingReview((await ctx.params).bookingId, session.user.id));
  } catch (err) {
    return fail(err);
  }
}

/** POST { rating: 'positive'|'negative', comment? } — review the professional once the job is done. */
export async function POST(request: Request, ctx: Ctx) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Send your review.' }, { status: 400 });
  try {
    return NextResponse.json(await submitBookingReview((await ctx.params).bookingId, session.user.id, body), { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
