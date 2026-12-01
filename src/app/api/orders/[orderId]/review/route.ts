import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getOrderReview, ReviewError, submitOrderReview } from '@/lib/services/reviews';

type Ctx = { params: Promise<{ orderId: string }> };

const fail = (err: unknown) => {
  if (err instanceof ReviewError) return NextResponse.json({ error: err.message }, { status: err.status });
  throw err;
};

/** GET — whether this order can be reviewed and the reviews already left (the order's customer only). */
export async function GET(_req: Request, ctx: Ctx) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  try {
    return NextResponse.json(getOrderReview((await ctx.params).orderId, session.user.id));
  } catch (err) {
    return fail(err);
  }
}

/** POST { vendor: { rating: 'positive'|'negative', comment? }, agent?: { rating, comment? } } — review a completed order once. */
export async function POST(request: Request, ctx: Ctx) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { vendor?: Record<string, unknown>; agent?: Record<string, unknown> } | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Send your review.' }, { status: 400 });
  try {
    return NextResponse.json(await submitOrderReview((await ctx.params).orderId, session.user.id, body), { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
