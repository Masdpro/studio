import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { supportMessages, supportTickets, users } from '@/db/schema';
import { createNotification } from '@/lib/services/notifications';

/**
 * Help & support with a person: the customer taps "Talk to a person" in the help chat, the case lands in
 * the admin support inbox (admins are notified), and the team's replies show in the customer's chat.
 * One open case per customer; a new message after a case was closed opens a new one.
 */

export class SupportError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const MAX_SUPPORT_MESSAGE = 1500;
const MAX_TRANSCRIPT = 20;

type Ticket = typeof supportTickets.$inferSelect;
export type SupportLine = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: Date };

const preview = (s: string) => (s.length > 90 ? `${s.slice(0, 87)}…` : s);
export const caseNumber = (id: string) => `#${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

function clean(body: unknown): string {
  const text = typeof body === 'string' ? body.trim() : '';
  if (!text) throw new SupportError('Type a message first.');
  if (text.length > MAX_SUPPORT_MESSAGE) throw new SupportError(`Keep it under ${MAX_SUPPORT_MESSAGE} characters.`);
  return text;
}

function linesOf(ticketId: string): SupportLine[] {
  return db.select({ id: supportMessages.id, sender: supportMessages.sender, body: supportMessages.body, createdAt: supportMessages.createdAt })
    .from(supportMessages).where(eq(supportMessages.ticketId, ticketId)).orderBy(asc(supportMessages.createdAt)).all();
}

function openTicketOf(userId: string): Ticket | undefined {
  return db.select().from(supportTickets).where(and(eq(supportTickets.userId, userId), eq(supportTickets.status, 'open'))).orderBy(desc(supportTickets.lastMessageAt)).get();
}

/** The customer's current case (open, or the most recent closed one) with its messages; marks the team's replies read. */
export function myTicket(userId: string) {
  const t = openTicketOf(userId) ?? db.select().from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.lastMessageAt)).get();
  if (!t) return { ticket: null };
  db.update(supportTickets).set({ userReadAt: new Date() }).where(eq(supportTickets.id, t.id)).run();
  return { ticket: { id: t.id, number: caseNumber(t.id), status: t.status, createdAt: t.createdAt }, messages: linesOf(t.id) };
}

/** Unread replies from the team, for the chat button's dot. */
export function unreadReplies(userId: string): number {
  const t = openTicketOf(userId);
  if (!t) return 0;
  const lines = linesOf(t.id);
  return lines.filter((l) => l.sender === 'admin' && (!t.userReadAt || l.createdAt > t.userReadAt)).length;
}

/**
 * The customer writes to a person. Starts a case if none is open (keeping what they asked the
 * assistant, so the team has the context) and tells every admin.
 */
export async function customerWrites(userId: string, input: { body?: unknown; transcript?: unknown }) {
  const body = clean(input.body);
  const now = new Date();
  let t = openTicketOf(userId);
  const isNew = !t;
  if (!t) {
    const id = randomUUID();
    db.insert(supportTickets).values({ id, userId, status: 'open', lastMessageAt: now, userReadAt: now, createdAt: now }).run();
    t = openTicketOf(userId)!;
    const transcript = Array.isArray(input.transcript) ? input.transcript : [];
    let at = now.getTime() - transcript.length - 1;
    for (const l of transcript.slice(-MAX_TRANSCRIPT)) {
      const role = l?.role === 'ai' ? 'ai' : l?.role === 'user' ? 'user' : null;
      const text = typeof l?.text === 'string' ? l.text.trim().slice(0, MAX_SUPPORT_MESSAGE) : '';
      if (role && text) db.insert(supportMessages).values({ id: randomUUID(), ticketId: id, sender: role, body: text, createdAt: new Date(at++) }).run();
    }
  }
  db.insert(supportMessages).values({ id: randomUUID(), ticketId: t.id, sender: 'user', body, createdAt: now }).run();
  db.update(supportTickets).set({ lastMessageAt: now, userReadAt: now }).where(eq(supportTickets.id, t.id)).run();

  const who = db.select({ n: users.displayName, e: users.email }).from(users).where(eq(users.id, userId)).get();
  const name = who?.n?.trim() || who?.e || 'A customer';
  const admins = db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).all();
  for (const a of admins) {
    await createNotification({
      userId: a.id,
      message: `${isNew ? 'New support case' : 'Support'} ${caseNumber(t.id)} · ${name}: ${preview(body)}`,
      category: 'Activity',
      link: `/admin/support?t=${t.id}`,
      iconName: 'MessageSquare',
    });
  }
  return myTicket(userId);
}

/** The admin inbox: open cases first, newest activity first. */
export function listTickets() {
  const list = db.select().from(supportTickets).orderBy(desc(supportTickets.lastMessageAt)).limit(200).all();
  const ids = list.map((t) => t.userId);
  const people = ids.length ? db.select({ id: users.id, n: users.displayName, e: users.email }).from(users).where(inArray(users.id, ids)).all() : [];
  const byId = new Map(people.map((p) => [p.id, p]));
  return list
    .map((t) => {
      const lines = linesOf(t.id);
      const last = lines[lines.length - 1];
      const unread = lines.some((l) => l.sender === 'user' && (!t.adminReadAt || l.createdAt > t.adminReadAt));
      const p = byId.get(t.userId);
      return { id: t.id, number: caseNumber(t.id), status: t.status, customer: p?.n?.trim() || p?.e || 'Customer', email: p?.e ?? '', lastAt: t.lastMessageAt, last: last ? { sender: last.sender, body: preview(last.body) } : null, unread };
    })
    .sort((a, b) => (a.status === b.status ? +b.lastAt - +a.lastAt : a.status === 'open' ? -1 : 1));
}

function ticketById(id: string): Ticket {
  const t = db.select().from(supportTickets).where(eq(supportTickets.id, id)).get();
  if (!t) throw new SupportError('Support case not found.', 404);
  return t;
}

/** One case for the team, with the customer's details; marks it read. */
export function ticketForAdmin(id: string) {
  const t = ticketById(id);
  db.update(supportTickets).set({ adminReadAt: new Date() }).where(eq(supportTickets.id, id)).run();
  const p = db.select({ n: users.displayName, e: users.email, phone: users.phone }).from(users).where(eq(users.id, t.userId)).get();
  return {
    ticket: { id: t.id, number: caseNumber(t.id), status: t.status, createdAt: t.createdAt, customer: { id: t.userId, name: p?.n ?? '', email: p?.e ?? '', phone: p?.phone ?? '' } },
    messages: linesOf(t.id),
  };
}

/** A team member answers; the customer is notified and sees it in their Help & support chat. */
export async function adminReplies(adminId: string, id: string, bodyIn: unknown) {
  const body = clean(bodyIn);
  const t = ticketById(id);
  const now = new Date();
  db.insert(supportMessages).values({ id: randomUUID(), ticketId: id, sender: 'admin', senderId: adminId, body, createdAt: now }).run();
  db.update(supportTickets).set({ lastMessageAt: now, adminReadAt: now, status: 'open' }).where(eq(supportTickets.id, id)).run();
  await createNotification({ userId: t.userId, message: `Closebuy support: ${preview(body)}`, category: 'Activity', link: '/support', iconName: 'MessageSquare' });
  return ticketForAdmin(id);
}

export function setStatus(id: string, status: 'open' | 'closed') {
  ticketById(id);
  db.update(supportTickets).set({ status }).where(eq(supportTickets.id, id)).run();
  return ticketForAdmin(id);
}
