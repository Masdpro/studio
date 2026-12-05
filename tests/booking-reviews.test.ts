/** Customers review the professional (thumbs up or down) once a booking's job is done. */
import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { bookings, notifications, users } from '@/db/schema';
import { postEntry } from '@/lib/services/wallets';
import { createBooking, createService, lagosMoment, saveServiceSettings } from '@/lib/services/bookings';
import { listedProviders } from '@/lib/services/providers';
import { GET, POST } from '@/app/api/bookings/[bookingId]/review/route';
import { GET as providerReviews } from '@/app/api/providers/[providerId]/reviews/route';
import { jsonRequest, makeProvider, makeUser, params, signInAs } from './helpers';

const NOW = lagosMoment('2030-03-04', '08:00');

async function booking(status: 'Completed' | 'Confirmed' = 'Completed', provider = makeProvider()) {
  saveServiceSettings(provider, { instantBooking: true });
  const svc = createService(provider, { name: 'Braids', price: 8000, durationMin: 60, location: 'shop' });
  const customer = makeUser();
  postEntry({ id: `topup:${randomUUID()}`, userId: customer, type: 'funding', amount: 20000, description: 'Test top-up' });
  const b = await createBooking({ customerId: customer, serviceId: svc.id, startsAt: lagosMoment('2030-03-05', '10:00'), now: NOW });
  if (status === 'Completed') db.update(bookings).set({ status: 'Completed' }).where(eq(bookings.id, b.id)).run();
  return { provider, customer, id: b.id };
}
const post = (id: string, body: unknown) => POST(jsonRequest('POST', body), params({ bookingId: id }));
const get = (id: string) => GET(jsonRequest('GET'), params({ bookingId: id }));

describe('reviewing a professional after a booking', () => {
  it('lets the customer review a finished job once, and tells the professional', async () => {
    const b = await booking();
    signInAs(b.customer);
    expect(await (await get(b.id)).json()).toEqual({ canReview: true, review: null });
    const res = await post(b.id, { rating: 'positive', comment: '  Neat   braids, on time ' });
    expect(res.status).toBe(201);
    expect((await res.json()).review).toMatchObject({ rating: 'positive', comment: 'Neat braids, on time' });
    expect((await post(b.id, { rating: 'negative' })).status).toBe(409);
    const told = db.select().from(notifications).where(eq(notifications.userId, b.provider)).all();
    expect(told.some((n) => n.message.includes('thumbs up') && n.link === '/provider/dashboard#reviews')).toBe(true);
  });

  it('refuses unfinished jobs, other people and bad ratings', async () => {
    const b = await booking('Confirmed');
    signInAs(b.customer);
    expect((await (await get(b.id)).json()).canReview).toBe(false);
    expect((await post(b.id, { rating: 'positive' })).status).toBe(409);
    const done = await booking();
    signInAs(makeUser());
    expect((await post(done.id, { rating: 'positive' })).status).toBe(404);
    signInAs(null);
    expect((await post(done.id, { rating: 'positive' })).status).toBe(401);
    signInAs(done.customer);
    expect((await post(done.id, { rating: 5 })).status).toBe(400);
    expect((await post(done.id, {})).status).toBe(400);
  });

  it('shows the score on listings and first-name comments publicly', async () => {
    const provider = makeProvider();
    for (const [rating, comment] of [['positive', 'Lovely work'], ['positive', null], ['negative', 'Late']] as const) {
      const b = await booking('Completed', provider);
      db.update(users).set({ displayName: 'Ada Obi' }).where(eq(users.id, b.customer)).run();
      signInAs(b.customer);
      await post(b.id, { rating, comment });
    }
    signInAs(null);
    const d = await (await providerReviews(new Request('http://test.local/api'), { params: Promise.resolve({ providerId: provider }) })).json();
    expect(d.summary).toEqual({ positive: 2, total: 3, percent: 67 });
    expect(d.reviews.map((r: any) => r.comment).filter(Boolean).sort()).toEqual(['Late', 'Lovely work']);
    expect(JSON.stringify(d)).not.toContain('Obi');
    expect(listedProviders(NOW).find((p) => p.id === provider)?.reviews).toEqual({ positive: 2, total: 3, percent: 67 });
  });
});
