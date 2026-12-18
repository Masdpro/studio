import { NextResponse } from 'next/server';
import { db } from '@/db';
import { bookingErrorResponse, providerOr401, readJson } from '@/lib/booking-api';
import { BookingError, createService, listServices } from '@/lib/services/bookings';
import { listingsHidden } from '@/lib/verification';

const MAX = 30;

/**
 * Quick add: POST { services: [{ name, description, price, priceFrom, durationMin, location, callOutFee }] }
 * adds several services at once. Allowed at any stage; before approval they're saved hidden.
 * Ones already on the list (same name) are skipped. All are saved together, or none if one is wrong.
 */
export async function POST(request: Request) {
  const v = await providerOr401({ listing: true });
  if ('res' in v) return v.res;
  const { services } = await readJson(request);
  if (!Array.isArray(services) || services.length === 0) return NextResponse.json({ error: 'Choose at least one service.' }, { status: 400 });
  if (services.length > MAX) return NextResponse.json({ error: `You can add up to ${MAX} services at a time.` }, { status: 400 });
  const have = new Set(listServices(v.id, { includePaused: true }).map((s) => s.name.trim().toLowerCase()));
  const fresh = (services as Record<string, unknown>[]).filter((s) => {
    const key = typeof s?.name === 'string' ? s.name.trim().toLowerCase() : '';
    if (!key || have.has(key)) return false;
    have.add(key);
    return true;
  });
  const hidden = listingsHidden(v.id, 'provider');
  try {
    // One transaction: a mistake in any of them saves none (createService is synchronous).
    const created = db.transaction(() => fresh.map((s) => {
      const name = typeof s.name === 'string' ? s.name.trim() : '';
      try {
        return createService(v.id, {
          name,
          description: typeof s.description === 'string' ? s.description : null,
          price: Number(s.price),
          priceFrom: !!s.priceFrom,
          durationMin: Number(s.durationMin),
          location: s.location as 'shop' | 'home' | 'either',
          callOutFee: s.callOutFee === undefined ? undefined : (s.callOutFee as number | null),
          paused: hidden,
        });
      } catch (err) {
        if (err instanceof BookingError) throw new BookingError(`${name}: ${err.message}`);
        throw err;
      }
    }));
    return NextResponse.json({ created: created.length, skipped: services.length - fresh.length, live: !hidden, hidden }, { status: 201 });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
