import { NextResponse } from 'next/server';
import { createService, listServices } from '@/lib/services/bookings';
import { portfolioFor } from '@/lib/services/providers';
import { bookingErrorResponse, providerOr401, readJson } from '@/lib/booking-api';
import { listingsHidden } from '@/lib/verification';

/** The signed-in provider's services (paused ones included), each with its portfolio photos. */
export async function GET() {
  const v = await providerOr401();
  if ('res' in v) return v.res;
  const services = listServices(v.id, { includePaused: true }).map((s) => ({ ...s, portfolio: portfolioFor(s.id) }));
  return NextResponse.json({ services });
}

/**
 * Adds a service. Allowed at any stage of verification so the business can get set up; before approval it's
 * saved hidden, and can be shown to customers once Closebuy has approved the business.
 */
export async function POST(request: Request) {
  const v = await providerOr401({ listing: true });
  if ('res' in v) return v.res;
  try {
    const hidden = listingsHidden(v.id, 'provider');
    const input = (await readJson(request)) as any;
    return NextResponse.json({ service: { ...createService(v.id, { ...input, paused: hidden || !!input.paused }), portfolio: [] }, hidden }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
