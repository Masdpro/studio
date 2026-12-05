import { NextResponse } from 'next/server';
import { BookingError, cancelBooking, cancelRestOfSeries, customerCancelTerms, getBooking, rescheduleBooking, seriesFrom } from '@/lib/services/bookings';
import { bookingErrorResponse, readJson, signedInId } from '@/lib/booking-api';

type Ctx = { params: Promise<{ bookingId: string }> };

/** What cancelling now would refund. */
export async function GET(_request: Request, ctx: Ctx) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  const { bookingId } = await ctx.params;
  const b = getBooking(bookingId);
  if (!b || b.customerId !== id) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  // For a repeat booking: what cancelling this and every later session would refund.
  const rest = b.seriesId ? seriesFrom(b) : [];
  const series = rest.length > 1
    ? rest.reduce((t, x) => { const c = customerCancelTerms(x); return { sessions: t.sessions + 1, refund: t.refund + c.refund, providerKeeps: t.providerKeeps + c.providerKeeps }; }, { sessions: 0, refund: 0, providerKeeps: 0 })
    : null;
  return NextResponse.json({ terms: customerCancelTerms(b), series });
}

/** { action: cancel | reschedule, startsAt? } */
export async function POST(request: Request, ctx: Ctx) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  const { bookingId } = await ctx.params;
  const body = await readJson(request);
  try {
    if (body.action === 'cancel' && body.series) {
      // This session and every later one in its repeat series.
      const { booking, refund, providerKeeps, cancelled } = await cancelRestOfSeries(id, bookingId);
      return NextResponse.json({ booking: { ...booking, completionCode: '' }, refund, providerKeeps, cancelled });
    }
    if (body.action === 'cancel') {
      const { booking, refund, providerKeeps } = await cancelBooking('customer', id, bookingId);
      return NextResponse.json({ booking: { ...booking, completionCode: '' }, refund, providerKeeps, cancelled: 1 });
    }
    if (body.action === 'reschedule') return NextResponse.json({ booking: await rescheduleBooking('customer', id, bookingId, Number(body.startsAt)) });
    throw new BookingError('Unknown action.');
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
