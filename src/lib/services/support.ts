import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { supportMessages, supportTickets, users } from '@/db/schema';
import { createNotification } from '@/lib/services/notifications';
import { log } from '@/lib/log';

/**
 * Help & support chats with Closebuy's team. Each chat (a "case") is its own conversation in the customer's
 * chat list, next to their chats with businesses, with its own history. The customer's first message opens
 * a chat (with an automatic reply) and lands in the admin support inbox. When the team has replied and the
 * customer goes quiet, a reminder goes out after 25 minutes and the chat closes after 30. A new message
 * after that starts a new chat. Only one chat is open at a time.
 */

export class SupportError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const MAX_SUPPORT_MESSAGE = 1500;
/** Quiet time after the team's last reply before the reminder, and before the chat closes. */
export const REMIND_AFTER_MS = 25 * 60_000;
export const CLOSE_AFTER_MS = 30 * 60_000;

type Ticket = typeof supportTickets.$inferSelect;
export type SupportLine = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: Date };

/** The automatic first reply on a new chat. */
export const autoReply = (number: string) =>
  `Thanks for reaching out! We've received your message and opened case ${number}. A member of our team will reply here as soon as possible. You can add more details in the meantime.`;
export const REMINDER = "Are you still there? This chat will close in 5 minutes if we don't hear from you.";
export const CLOSED_NOTE = 'This chat has been closed because we didn’t hear back. If you still need help, start a new chat anytime.';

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

function ownTicket(userId: string, ticketId: string): Ticket {
  const t = db.select().from(supportTickets).where(and(eq(supportTickets.id, ticketId), eq(supportTickets.userId, userId))).get();
  if (!t) throw new SupportError('Chat not found.', 404);
  return t;
}

/** Lines from the team (replies, reminders, the closing note) the customer hasn't seen yet. */
const unseen = (t: Ticket, lines: SupportLine[]) => lines.filter((l) => l.sender !== 'user' && (!t.userReadAt || l.createdAt > t.userReadAt)).length;

/**
 * One chat with its history: `ticketId`, or else the open chat ({ ticket: null } when there is none, i.e. a
 * new chat). Marks the team's lines read.
 */
export function myTicket(userId: string, ticketId?: string | null) {
  const t = ticketId ? ownTicket(userId, ticketId) : openTicketOf(userId);
  if (!t) return { ticket: null };
  db.update(supportTickets).set({ userReadAt: new Date() }).where(eq(supportTickets.id, t.id)).run();
  return { ticket: { id: t.id, number: caseNumber(t.id), status: t.status, createdAt: t.createdAt }, messages: linesOf(t.id) };
}

/** The customer's support chats for their chat list, newest activity first (nothing marked read). */
export function myCases(userId: string) {
  const list = db.select().from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.lastMessageAt)).limit(50).all();
  return list.map((t) => {
    const lines = linesOf(t.id);
    const last = lines[lines.length - 1];
    return {
      id: t.id,
      number: caseNumber(t.id),
      status: t.status,
      lastAt: last?.createdAt ?? t.lastMessageAt,
      last: last ? { body: preview(last.body), mine: last.sender === 'user' } : null,
      unread: unseen(t, lines),
    };
  });
}

/** Unseen lines from the team across all the customer's chats, for the chat button's dot. */
export function unreadReplies(userId: string): number {
  return myCases(userId).reduce((n, c) => n + c.unread, 0);
}

/**
 * The customer writes to the team: into their open chat, or a new one if none is open. `ticketId`, when
 * given, is the chat they're looking at; a closed one can't be written in (they start a new chat instead).
 */
export async function customerWrites(userId: string, input: { body?: unknown; ticketId?: unknown }) {
  const body = clean(input.body);
  if (typeof input.ticketId === 'string' && input.ticketId) {
    const viewed = ownTicket(userId, input.ticketId);
    if (viewed.status === 'closed') throw new SupportError('This chat is closed. Start a new chat to write to us.', 409);
  }
  const now = new Date();
  let t = openTicketOf(userId);
  const isNew = !t;
  if (!t) {
    db.insert(supportTickets).values({ id: randomUUID(), userId, status: 'open', lastMessageAt: now, userReadAt: now, createdAt: now }).run();
    t = openTicketOf(userId)!;
  }
  db.insert(supportMessages).values({ id: randomUUID(), ticketId: t.id, sender: 'user', body, createdAt: now }).run();
  let seenUntil = now;
  if (isNew) {
    // An automatic reply, so the customer knows the message arrived while they wait for a person.
    seenUntil = new Date(now.getTime() + 1);
    db.insert(supportMessages).values({ id: randomUUID(), ticketId: t.id, sender: 'ai', body: autoReply(caseNumber(t.id)), createdAt: seenUntil }).run();
  }
  db.update(supportTickets).set({ lastMessageAt: now, userReadAt: seenUntil }).where(eq(supportTickets.id, t.id)).run();

  const who = db.select({ n: users.displayName, e: users.email }).from(users).where(eq(users.id, userId)).get();
  const name = who?.n?.trim() || who?.e || 'A customer';
  const admins = db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).all();
  for (const a of admins) {
    await createNotification({
      userId: a.id,
      message: `${isNew ? 'New support chat' : 'Support'} ${caseNumber(t.id)} · ${name}: ${preview(body)}`,
      category: 'Activity',
      link: `/admin/support?t=${t.id}`,
      iconName: 'MessageSquare',
    });
  }
  return myTicket(userId, t.id);
}

/**
 * Closes chats the customer has gone quiet on: once the team has replied and the customer hasn't answered,
 * a reminder goes out (in the chat and as a notification) after 25 minutes, and the chat closes after 30.
 * A chat still waiting on the team is never closed. Runs every minute.
 */
export async function runSupportTimeouts(now = Date.now()) {
  let reminded = 0;
  let closed = 0;
  const open = db.select().from(supportTickets).where(eq(supportTickets.status, 'open')).all();
  for (const t of open) {
    const lines = linesOf(t.id);
    let lastTeam = -1;
    lines.forEach((l, i) => { if (l.sender === 'admin') lastTeam = i; });
    if (lastTeam < 0) continue; // nobody from the team has answered yet
    const after = lines.slice(lastTeam + 1);
    if (after.some((l) => l.sender === 'user')) continue; // the customer answered: it's the team's turn
    const quiet = now - lines[lastTeam].createdAt.getTime();
    if (quiet >= CLOSE_AFTER_MS) {
      db.insert(supportMessages).values({ id: randomUUID(), ticketId: t.id, sender: 'ai', body: CLOSED_NOTE, createdAt: new Date(now) }).run();
      db.update(supportTickets).set({ status: 'closed', lastMessageAt: new Date(now) }).where(eq(supportTickets.id, t.id)).run();
      closed++;
    } else if (quiet >= REMIND_AFTER_MS && !after.some((l) => l.body === REMINDER)) {
      db.insert(supportMessages).values({ id: randomUUID(), ticketId: t.id, sender: 'ai', body: REMINDER, createdAt: new Date(now) }).run();
      db.update(supportTickets).set({ lastMessageAt: new Date(now) }).where(eq(supportTickets.id, t.id)).run();
      await createNotification({ userId: t.userId, message: `Closebuy support: ${REMINDER}`, category: 'Activity', link: `/support?t=${t.id}`, iconName: 'MessageSquare' });
      reminded++;
    }
  }
  return { reminded, closed };
}

let timer: ReturnType<typeof setInterval> | null = null;
/** Starts the once-a-minute support chat timer (server start). */
export function startSupportSchedule() {
  if (timer || process.env.NODE_ENV === 'test') return;
  timer = setInterval(() => {
    runSupportTimeouts().catch((err) => log.error('Support chat timer failed', { area: 'jobs', err }));
  }, 60_000);
  timer.unref?.();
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
  // Replying reopens a closed chat, unless the customer has since started another one.
  const newer = t.status === 'closed' ? openTicketOf(t.userId) : undefined;
  if (newer) throw new SupportError(`This chat is closed and the customer has a newer one open (${caseNumber(newer.id)}). Reply there.`, 409);
  const now = new Date();
  db.insert(supportMessages).values({ id: randomUUID(), ticketId: id, sender: 'admin', senderId: adminId, body, createdAt: now }).run();
  db.update(supportTickets).set({ lastMessageAt: now, adminReadAt: now, status: 'open' }).where(eq(supportTickets.id, id)).run();
  await createNotification({ userId: t.userId, message: `Closebuy support: ${preview(body)}`, category: 'Activity', link: `/support?t=${id}`, iconName: 'MessageSquare' });
  return ticketForAdmin(id);
}

export function setStatus(id: string, status: 'open' | 'closed') {
  const t = ticketById(id);
  const newer = status === 'open' && t.status === 'closed' ? openTicketOf(t.userId) : undefined;
  if (newer) throw new SupportError(`The customer has a newer chat open (${caseNumber(newer.id)}).`, 409);
  db.update(supportTickets).set({ status }).where(eq(supportTickets.id, id)).run();
  return ticketForAdmin(id);
}
