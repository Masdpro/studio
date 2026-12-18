import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { userHasRole } from '@/lib/roles';
import { listingBlockReason, tradingBlockReason } from '@/lib/verification';
import { BookingError } from '@/lib/services/bookings';
import { log } from '@/lib/log';

/** The signed-in user's id, or null. */
export async function signedInId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

/**
 * The signed-in service provider's id, or a response to send back. Set `trading` for actions that need an
 * approved provider, `listing` for adding services (any registered provider; saved hidden until approval).
 */
export async function providerOr401(opts: { trading?: boolean; listing?: boolean } = {}): Promise<{ id: string } | { res: NextResponse }> {
  const id = await signedInId();
  if (!id) return { res: NextResponse.json({ error: 'Sign-in required.' }, { status: 401 }) };
  if (!userHasRole(id, 'provider')) return { res: NextResponse.json({ error: 'Sign in with a service business to do this.' }, { status: 403 }) };
  if (opts.listing && !opts.trading) {
    const blocked = listingBlockReason(id, 'provider');
    if (blocked) return { res: NextResponse.json({ error: blocked }, { status: 403 }) };
  }
  if (opts.trading) {
    const blocked = tradingBlockReason(id, 'provider');
    if (blocked) return { res: NextResponse.json({ error: blocked }, { status: 403 }) };
  }
  return { id };
}

/** Turns a BookingError into its message and status; anything else is logged as a 500. */
export function bookingErrorResponse(err: unknown) {
  if (err instanceof BookingError) return NextResponse.json({ error: err.message, code: err.code, ...err.extra }, { status: err.status });
  log.error('Booking request failed', { area: 'bookings', err });
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

export async function readJson(request: Request): Promise<Record<string, any>> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}
