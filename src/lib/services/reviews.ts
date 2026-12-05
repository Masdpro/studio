import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { bookings, orders, reviews, users } from '@/db/schema';
import { ORDER_COMPLETED } from '@/lib/state-machines/order';
import { createNotification } from '@/lib/services/notifications';

/**
 * Reviews after an order: the customer gives the shop (and the rider, for a delivery) a thumbs up or
 * down with an optional comment. One review of each per order, only once the order is completed, and
 * it can't be changed afterwards. Shops' scores show on their store pages.
 *
 * Bookings work the same way: after a completed job the customer reviews the professional once
 * (stored with the booking's id in `order_id` and reviewee type 'provider').
 */

export type Rating = 'positive' | 'negative';
export type RevieweeType = 'vendor' | 'delivery_agent' | 'provider';
export type ReviewInput = { rating?: unknown; comment?: unknown };
export type OrderReview = { rating: Rating; comment: string | null; createdAt: Date };

export class ReviewError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const MAX_COMMENT = 500;

function clean(input: ReviewInput | undefined, who: string): { rating: Rating; comment: string | null } | null {
  if (!input || input.rating === undefined || input.rating === null || input.rating === '') return null;
  if (input.rating !== 'positive' && input.rating !== 'negative') throw new ReviewError(`Rate the ${who} with a thumbs up or down.`);
  if (input.comment != null && typeof input.comment !== 'string') throw new ReviewError('Invalid comment.');
  const comment = (input.comment ?? '').replace(/\s+/g, ' ').trim();
  if (comment.length > MAX_COMMENT) throw new ReviewError(`Keep your comment under ${MAX_COMMENT} characters.`);
  return { rating: input.rating, comment: comment || null };
}

/** The reviews already left on this order (by its customer), or nothing. */
export function getOrderReview(orderId: string, customerId: string) {
  const order = db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!order || order.customerId !== customerId) throw new ReviewError('Order not found.', 404);
  const rows = db.select().from(reviews).where(eq(reviews.orderId, orderId)).all();
  const pick = (t: RevieweeType): OrderReview | null => {
    const r = rows.find((x) => x.revieweeType === t);
    return r ? { rating: r.rating, comment: r.comment, createdAt: r.createdAt } : null;
  };
  return {
    canReview: ORDER_COMPLETED.includes(order.status as never),
    hasRider: !!order.deliveryAgentId,
    vendor: pick('vendor'),
    agent: pick('delivery_agent'),
  };
}

/** Saves the customer's reviews of the shop and (optionally) the rider on a completed order. */
export async function submitOrderReview(orderId: string, customerId: string, body: { vendor?: ReviewInput; agent?: ReviewInput }) {
  const order = db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!order || order.customerId !== customerId) throw new ReviewError('Order not found.', 404);
  if (!ORDER_COMPLETED.includes(order.status as never)) throw new ReviewError('You can review an order once you have received it.', 409);

  const vendor = clean(body.vendor, 'shop');
  const agent = clean(body.agent, 'rider');
  if (agent && !order.deliveryAgentId) throw new ReviewError('This order had no rider to review.');
  if (!vendor && !agent) throw new ReviewError('Rate the shop with a thumbs up or down.');

  const existing = new Set(db.select({ t: reviews.revieweeType }).from(reviews).where(eq(reviews.orderId, orderId)).all().map((r) => r.t));
  if ((vendor && existing.has('vendor')) || (agent && existing.has('delivery_agent'))) throw new ReviewError('You have already reviewed this order.', 409);

  const now = new Date();
  const rows = [
    vendor && { id: randomUUID(), orderId, reviewerId: customerId, revieweeType: 'vendor' as const, revieweeId: order.vendorId, ...vendor, createdAt: now },
    agent && { id: randomUUID(), orderId, reviewerId: customerId, revieweeType: 'delivery_agent' as const, revieweeId: order.deliveryAgentId!, ...agent, createdAt: now },
  ].filter((r): r is NonNullable<typeof r> => !!r);
  try {
    db.insert(reviews).values(rows).run();
  } catch {
    // Two taps at once: the unique index keeps only the first.
    throw new ReviewError('You have already reviewed this order.', 409);
  }

  const ref = order.id.slice(-6).toUpperCase();
  for (const r of rows) {
    const thumbs = r.rating === 'positive' ? 'a thumbs up' : 'a thumbs down';
    await createNotification({
      userId: r.revieweeId,
      message: `A customer gave you ${thumbs} for order ${ref}.${r.comment ? ` “${r.comment.length > 120 ? `${r.comment.slice(0, 117)}…` : r.comment}”` : ''}`,
      category: 'Activity',
      link: r.revieweeType === 'vendor' ? '/vendor/dashboard?tab=reviews' : '/delivery-agent/dashboard',
    });
  }
  return getOrderReview(orderId, customerId);
}

/** Whether this booking can be reviewed, and the review already left (its customer only). */
export function getBookingReview(bookingId: string, customerId: string) {
  const b = db.select().from(bookings).where(eq(bookings.id, bookingId)).get();
  if (!b || b.customerId !== customerId) throw new ReviewError('Booking not found.', 404);
  const r = db.select().from(reviews).where(and(eq(reviews.orderId, bookingId), eq(reviews.revieweeType, 'provider'))).get();
  return {
    canReview: b.status === 'Completed',
    review: r ? ({ rating: r.rating, comment: r.comment, createdAt: r.createdAt } satisfies OrderReview) : null,
  };
}

/** Saves the customer's thumbs up or down (and optional comment) for the professional on a completed booking, once. */
export async function submitBookingReview(bookingId: string, customerId: string, body: ReviewInput) {
  const b = db.select().from(bookings).where(eq(bookings.id, bookingId)).get();
  if (!b || b.customerId !== customerId) throw new ReviewError('Booking not found.', 404);
  if (b.status !== 'Completed') throw new ReviewError('You can review a booking once the job is done.', 409);
  const r = clean(body, 'professional');
  if (!r) throw new ReviewError('Rate the professional with a thumbs up or down.');
  try {
    db.insert(reviews)
      .values({ id: randomUUID(), orderId: bookingId, reviewerId: customerId, revieweeType: 'provider', revieweeId: b.providerId, ...r, createdAt: new Date() })
      .run();
  } catch {
    // Reviewed already (or two taps at once): the unique index keeps only the first.
    throw new ReviewError('You have already reviewed this booking.', 409);
  }
  const thumbs = r.rating === 'positive' ? 'a thumbs up' : 'a thumbs down';
  await createNotification({
    userId: b.providerId,
    message: `A customer gave you ${thumbs} for booking ${bookingId.slice(0, 8).toUpperCase()}.${r.comment ? ` “${r.comment.length > 120 ? `${r.comment.slice(0, 117)}…` : r.comment}”` : ''}`,
    category: 'Activity',
    link: '/provider/dashboard#reviews',
  });
  return getBookingReview(bookingId, customerId);
}

export type ReviewSummary = { positive: number; total: number; percent: number | null };

/** How many thumbs up out of all reviews; `percent` is null until there are any. */
export function reviewSummary(type: RevieweeType, id: string): ReviewSummary {
  const row = db
    .select({ total: sql<number>`count(*)`, positive: sql<number>`sum(case when ${reviews.rating} = 'positive' then 1 else 0 end)` })
    .from(reviews)
    .where(and(eq(reviews.revieweeType, type), eq(reviews.revieweeId, id)))
    .get();
  const total = Number(row?.total ?? 0), positive = Number(row?.positive ?? 0);
  return { positive, total, percent: total ? Math.round((positive / total) * 100) : null };
}

/** Scores for many shops at once (for shop lists). */
export function reviewSummaries(type: RevieweeType, ids: string[]): Record<string, ReviewSummary> {
  if (!ids.length) return {};
  const rows = db
    .select({ id: reviews.revieweeId, total: sql<number>`count(*)`, positive: sql<number>`sum(case when ${reviews.rating} = 'positive' then 1 else 0 end)` })
    .from(reviews)
    .where(and(eq(reviews.revieweeType, type), inArray(reviews.revieweeId, ids)))
    .groupBy(reviews.revieweeId)
    .all();
  return Object.fromEntries(rows.map((r) => [r.id, { positive: Number(r.positive), total: Number(r.total), percent: Math.round((Number(r.positive) / Number(r.total)) * 100) }]));
}

/** Recent reviews with comments first-name-only, newest first. */
export function recentReviews(type: RevieweeType, id: string, limit = 20) {
  const rows = db
    .select({ id: reviews.id, rating: reviews.rating, comment: reviews.comment, createdAt: reviews.createdAt, name: users.displayName })
    .from(reviews)
    .leftJoin(users, eq(users.id, reviews.reviewerId))
    .where(and(eq(reviews.revieweeType, type), eq(reviews.revieweeId, id)))
    .orderBy(desc(reviews.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100))
    .all();
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    // First name only, and nothing for deleted accounts.
    by: r.name && !/^deleted/i.test(r.name) ? r.name.trim().split(/\s+/)[0] : 'A customer',
  }));
}
