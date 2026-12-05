import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, or } from 'drizzle-orm';
import { db } from '@/db';
import { bookings, conversations, messages, serviceProviders, users } from '@/db/schema';
import { createNotification } from '@/lib/services/notifications';
import { isListedProvider } from '@/lib/services/bookings';

/**
 * Customers and professionals talk in the app: before booking (a question from the professional's
 * page) and after (on a booking). One thread per customer and professional; phone numbers stay
 * private until a booking is active.
 */

export class MessageError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const MAX_MESSAGE = 1000;
type Conversation = typeof conversations.$inferSelect;
export type Message = { id: string; mine: boolean; body: string; bookingId: string | null; createdAt: Date };

const firstName = (name: string | null | undefined, fallback: string) => (name?.trim().split(/\s+/)[0] || fallback);

function providerOf(id: string) {
  return db.select({ id: serviceProviders.id, businessName: serviceProviders.businessName, slug: serviceProviders.slug, imageUrl: serviceProviders.imageUrl }).from(serviceProviders).where(eq(serviceProviders.id, id)).get();
}

function role(c: Conversation, userId: string): 'customer' | 'provider' {
  if (c.customerId === userId) return 'customer';
  if (c.providerId === userId) return 'provider';
  throw new MessageError('Conversation not found.', 404);
}

function getConversation(id: string): Conversation {
  const c = db.select().from(conversations).where(eq(conversations.id, id)).get();
  if (!c) throw new MessageError('Conversation not found.', 404);
  return c;
}

/** The thread between this customer and professional, created the first time. */
function threadFor(customerId: string, providerId: string, now: Date): Conversation {
  const existing = db.select().from(conversations).where(and(eq(conversations.customerId, customerId), eq(conversations.providerId, providerId))).get();
  if (existing) return existing;
  const row = { id: randomUUID(), customerId, providerId, lastMessageAt: now, customerReadAt: null, providerReadAt: null, createdAt: now };
  try {
    db.insert(conversations).values(row).run();
    return row;
  } catch {
    // Started at the same moment from another device: use that one.
    return db.select().from(conversations).where(and(eq(conversations.customerId, customerId), eq(conversations.providerId, providerId))).get()!;
  }
}

function cleanBody(v: unknown): string {
  const body = typeof v === 'string' ? v.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';
  if (!body) throw new MessageError('Write a message.');
  if (body.length > MAX_MESSAGE) throw new MessageError(`Keep messages under ${MAX_MESSAGE} characters.`);
  return body;
}

/**
 * Sends a message. Either into an existing thread (`conversationId`), to a professional from their
 * page (`providerId`, customers), or about a booking (`bookingId`, either side of it).
 */
export async function sendMessage(senderId: string, input: { conversationId?: unknown; providerId?: unknown; bookingId?: unknown; body: unknown }, now = new Date()) {
  const body = cleanBody(input.body);
  let c: Conversation;
  let bookingId: string | null = null;
  if (typeof input.conversationId === 'string' && input.conversationId) {
    c = getConversation(input.conversationId);
    role(c, senderId);
  } else if (typeof input.bookingId === 'string' && input.bookingId) {
    const b = db.select().from(bookings).where(eq(bookings.id, input.bookingId)).get();
    if (!b || (b.customerId !== senderId && b.providerId !== senderId)) throw new MessageError('Booking not found.', 404);
    c = threadFor(b.customerId, b.providerId, now);
    bookingId = b.id;
  } else if (typeof input.providerId === 'string' && input.providerId) {
    if (input.providerId === senderId) throw new MessageError('This is your own business.');
    if (!isListedProvider(input.providerId)) throw new MessageError('This business isn\'t taking messages right now.', 404);
    c = threadFor(senderId, input.providerId, now);
  } else {
    throw new MessageError('Who is this message for?');
  }
  const from = role(c, senderId);
  const id = randomUUID();
  db.transaction((tx) => {
    tx.insert(messages).values({ id, conversationId: c.id, senderId, body, bookingId, createdAt: now }).run();
    tx.update(conversations).set({ lastMessageAt: now, ...(from === 'customer' ? { customerReadAt: now } : { providerReadAt: now }) }).where(eq(conversations.id, c.id)).run();
  });

  // Tell the other side (push and in-app), with a short preview.
  const preview = body.length > 90 ? `${body.slice(0, 87)}…` : body;
  if (from === 'customer') {
    const u = db.select({ n: users.displayName }).from(users).where(eq(users.id, senderId)).get();
    await createNotification({ userId: c.providerId, message: `${firstName(u?.n, 'A customer')}: ${preview}`, category: 'Activity', link: `/messages?c=${c.id}`, iconName: 'MessageSquare' });
  } else {
    await createNotification({ userId: c.customerId, message: `${providerOf(c.providerId)?.businessName ?? 'A business'}: ${preview}`, category: 'Activity', link: `/messages?c=${c.id}`, iconName: 'MessageSquare' });
  }
  return { conversationId: c.id, message: { id, mine: true, body, bookingId, createdAt: now } satisfies Message };
}

/** The existing thread with a business (as its customer) or about a booking, without creating one; and who it's with. */
export function findThread(userId: string, q: { providerId?: string | null; bookingId?: string | null }): { conversationId: string | null; withName: string } {
  let customerId: string, providerId: string;
  if (q.bookingId) {
    const b = db.select().from(bookings).where(eq(bookings.id, q.bookingId)).get();
    if (!b || (b.customerId !== userId && b.providerId !== userId)) throw new MessageError('Booking not found.', 404);
    customerId = b.customerId;
    providerId = b.providerId;
  } else {
    customerId = userId;
    providerId = q.providerId!;
  }
  const c = db.select({ id: conversations.id }).from(conversations).where(and(eq(conversations.customerId, customerId), eq(conversations.providerId, providerId))).get();
  const withName = userId === providerId
    ? firstName(db.select({ n: users.displayName }).from(users).where(eq(users.id, customerId)).get()?.n, 'Customer')
    : providerOf(providerId)?.businessName ?? 'Business';
  return { conversationId: c?.id ?? null, withName };
}

export type ConversationSummary = {
  id: string;
  as: 'customer' | 'provider';
  /** The other side: the business (for a customer) or the customer's first name (for a business). */
  withName: string;
  withImage: string | null;
  providerSlug: string | null;
  last: { body: string; mine: boolean; at: Date } | null;
  unread: boolean;
};

/** Everyone this account is talking to, newest first. */
export function listConversations(userId: string): ConversationSummary[] {
  const rows = db.select().from(conversations).where(or(eq(conversations.customerId, userId), eq(conversations.providerId, userId))).orderBy(desc(conversations.lastMessageAt)).limit(100).all();
  return rows.map((c) => {
    const as = role(c, userId);
    const last = db.select().from(messages).where(eq(messages.conversationId, c.id)).orderBy(desc(messages.createdAt)).limit(1).get();
    const readAt = as === 'customer' ? c.customerReadAt : c.providerReadAt;
    const p = providerOf(c.providerId);
    const cust = as === 'provider' ? db.select({ n: users.displayName }).from(users).where(eq(users.id, c.customerId)).get() : null;
    return {
      id: c.id,
      as,
      withName: as === 'customer' ? p?.businessName ?? 'Business' : firstName(cust?.n, 'Customer'),
      withImage: as === 'customer' ? p?.imageUrl ?? null : null,
      providerSlug: p?.slug ?? null,
      last: last ? { body: last.body, mine: last.senderId === userId, at: last.createdAt } : null,
      unread: !!last && last.senderId !== userId && (!readAt || readAt < last.createdAt),
    };
  });
}

/** How many threads have a message this account hasn't read. */
export function unreadCount(userId: string): number {
  return listConversations(userId).filter((c) => c.unread).length;
}

/** A thread's messages (oldest first), marking it read for this account. */
export function readThread(userId: string, conversationId: string, now = new Date()) {
  const c = getConversation(conversationId);
  const as = role(c, userId);
  const list = db.select().from(messages).where(eq(messages.conversationId, c.id)).orderBy(asc(messages.createdAt)).all().slice(-300);
  db.update(conversations).set(as === 'customer' ? { customerReadAt: now } : { providerReadAt: now }).where(eq(conversations.id, c.id)).run();
  const summary = listConversations(userId).find((x) => x.id === c.id)!;
  return {
    conversation: { ...summary, unread: false },
    messages: list.map((m) => ({ id: m.id, mine: m.senderId === userId, body: m.body, bookingId: m.bookingId, createdAt: m.createdAt }) satisfies Message),
  };
}
