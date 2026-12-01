import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { notifications, orders, users } from '@/db/schema';
import { GET, POST } from '@/app/api/orders/[orderId]/review/route';
import { GET as shopReviews } from '@/app/api/vendors/[vendorId]/reviews/route';
import { deleteAccount } from '@/lib/services/account-deletion';
import { reviewSummaries } from '@/lib/services/reviews';
import { jsonRequest, makeOrder, makeUser, makeVendor, params, signInAs } from './helpers';

const post = (orderId: string, body: unknown) => POST(jsonRequest('POST', body), params({ orderId }));
const get = (orderId: string) => GET(jsonRequest('GET'), params({ orderId }));

function deliveredOrder(opts: { rider?: boolean } = {}) {
  const customer = makeUser();
  const vendor = makeVendor();
  const rider = opts.rider ? makeUser({ role: 'delivery_agent' }) : null;
  const id = makeOrder({ customerId: customer, vendorId: vendor, status: 'Delivered' });
  if (rider) db.update(orders).set({ deliveryAgentId: rider }).where(eq(orders.id, id)).run();
  return { customer, vendor, rider, id };
}

describe('order reviews', () => {
  it('lets the customer review the shop and rider once the order is delivered, once', async () => {
    const o = deliveredOrder({ rider: true });
    signInAs(o.customer);
    expect(await (await get(o.id)).json()).toMatchObject({ canReview: true, hasRider: true, vendor: null, agent: null });
    const res = await post(o.id, { vendor: { rating: 'positive', comment: '  Fresh   and fast ' }, agent: { rating: 'negative' } });
    expect(res.status).toBe(201);
    const after = await res.json();
    expect(after.vendor).toMatchObject({ rating: 'positive', comment: 'Fresh and fast' });
    expect(after.agent).toMatchObject({ rating: 'negative', comment: null });
    expect((await post(o.id, { vendor: { rating: 'negative' } })).status).toBe(409);
    // The shop and rider hear about it.
    const told = db.select().from(notifications).all().filter((n) => n.userId === o.vendor || n.userId === o.rider);
    expect(told.map((n) => n.userId).sort()).toEqual([o.vendor, o.rider].sort());
    expect(told.find((n) => n.userId === o.vendor)?.message).toContain('thumbs up');
  });

  it('refuses other people, unfinished orders, bad ratings and a rider review without a rider', async () => {
    const o = deliveredOrder();
    signInAs(makeUser());
    expect((await post(o.id, { vendor: { rating: 'positive' } })).status).toBe(404);
    signInAs(null);
    expect((await post(o.id, { vendor: { rating: 'positive' } })).status).toBe(401);
    signInAs(o.customer);
    expect((await post(o.id, { vendor: { rating: 5 } })).status).toBe(400);
    expect((await post(o.id, { vendor: { rating: 'positive', comment: 'x'.repeat(501) } })).status).toBe(400);
    expect((await post(o.id, { agent: { rating: 'positive' } })).status).toBe(400);
    expect((await post(o.id, {})).status).toBe(400);
    const pending = makeOrder({ customerId: o.customer, vendorId: o.vendor, status: 'Processing' });
    expect((await post(pending, { vendor: { rating: 'positive' } })).status).toBe(409);
  });

  it('shows the shop score and first-name comments publicly', async () => {
    const vendor = makeVendor();
    for (const [rating, comment] of [['positive', 'Lovely jollof'], ['positive', null], ['negative', 'Late']] as const) {
      const customer = makeUser();
      db.update(users).set({ displayName: 'Ada Obi' }).where(eq(users.id, customer)).run();
      const id = makeOrder({ customerId: customer, vendorId: vendor, status: 'PickedUpByCustomer' });
      signInAs(customer);
      await post(id, { vendor: { rating, comment } });
    }
    signInAs(null);
    const d = await (await shopReviews(new Request('http://test.local/api'), { params: Promise.resolve({ vendorId: vendor }) })).json();
    expect(d.summary).toEqual({ positive: 2, total: 3, percent: 67 });
    expect(d.reviews.map((r: any) => r.comment).filter(Boolean).sort()).toEqual(['Late', 'Lovely jollof']);
    expect(d.reviews[0].by).toBe('Ada');
    expect(JSON.stringify(d)).not.toContain('Obi');
    expect(reviewSummaries('vendor', [vendor])[vendor].percent).toBe(67);
  });

  it('keeps the rating but drops the comment when the reviewer deletes their account', async () => {
    const o = deliveredOrder();
    signInAs(o.customer);
    await post(o.id, { vendor: { rating: 'positive', comment: 'My name is Ada and I live at 3 Allen' } });
    const bcrypt = (await import('bcryptjs')).default;
    db.update(users).set({ passwordHash: await bcrypt.hash('pw-123456', 4) }).where(eq(users.id, o.customer)).run();
    await deleteAccount(o.customer, 'pw-123456');
    const d = await (await shopReviews(new Request('http://test.local/api'), { params: Promise.resolve({ vendorId: o.vendor }) })).json();
    expect(d.summary.total).toBe(1);
    expect(d.reviews[0]).toMatchObject({ comment: null, by: 'A customer' });
  });
});
