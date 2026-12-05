import { NextResponse } from 'next/server';
import { getBooking } from '@/lib/services/bookings';
import { getProvider } from '@/lib/services/providers';
import { signedInId } from '@/lib/booking-api';
import { bookingIcs } from '@/lib/booking-calendar';
import { db } from '@/db';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

/** The booking as a calendar file (.ics), for the customer or the professional. */
export async function GET(_request: Request, { params }: { params: Promise<{ bookingId: string }> }) {
  const id = await signedInId();
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  const b = getBooking((await params).bookingId);
  if (!b || (b.customerId !== id && b.providerId !== id)) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  const p = getProvider(b.providerId);
  const isProvider = id === b.providerId;
  const customer = isProvider ? db.select({ n: users.displayName }).from(users).where(eq(users.id, b.customerId)).get()?.n : null;
  const where = b.location === 'home' ? b.address ?? '' : p ? `${p.businessName}, ${p.streetAddress}, ${p.area}, ${p.city}` : '';
  const ics = bookingIcs({ id: b.id, serviceName: b.serviceName, with: isProvider ? customer ?? 'a customer' : p?.businessName ?? 'your professional', startsAt: b.startsAt.getTime(), endsAt: b.endsAt.getTime(), where });
  return new NextResponse(ics, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="closebuy-booking-${b.id.slice(0, 8)}.ics"` } });
}
