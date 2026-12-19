import { createHash } from 'crypto';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { bookings, conversations, errandQuotes, errandRequests, notifications, orders, supportTickets, users, verificationDocuments, wallets } from '@/db/schema';
import { getBranchForUser, getUserRoles } from '@/lib/roles';
import { roleApproval, tradingRolesOf } from '@/lib/verification';

/**
 * A short fingerprint of everything that can change for one person: their notifications, approval and
 * documents, orders, bookings, errands, wallet, chats and support (and, for riders, the jobs waiting to be
 * taken). The website and the app ask for it every few seconds; when it changes they reload what's on
 * screen, so approvals, new orders and status changes show up without leaving the page.
 */
export function pulseFor(userId: string): string {
  const parts: unknown[] = [];
  const roles = getUserRoles(userId);
  const branch = getBranchForUser(userId);

  const n = db.select({ c: sql<number>`count(*)`, last: sql<string>`max(${notifications.id} || ${notifications.createdAt})`, unread: sql<number>`sum(case when ${notifications.read} then 0 else 1 end)` }).from(notifications).where(eq(notifications.userId, userId)).get();
  parts.push('n', n?.c, n?.last, n?.unread);

  const u = db.select({ a: users.approvalStatus, e: users.emailVerifiedAt, p: users.phoneVerifiedAt }).from(users).where(eq(users.id, userId)).get();
  parts.push('u', u?.a, u?.e ? 1 : 0, u?.p ? 1 : 0);
  for (const r of tradingRolesOf(userId)) parts.push(r, roleApproval(userId, r).status);
  parts.push('d', db.select({ k: verificationDocuments.kind, id: verificationDocuments.id }).from(verificationDocuments).where(eq(verificationDocuments.userId, userId)).all().map((d) => d.k + d.id).sort().join(','));

  const mine = [eq(orders.customerId, userId), eq(orders.vendorId, userId), eq(orders.deliveryAgentId, userId)];
  if (branch) mine.push(eq(orders.branchId, branch.id));
  const o = db.select({ id: orders.id, s: orders.status, a: orders.deliveryAgentId }).from(orders).where(or(...mine)).orderBy(desc(orders.createdAt)).limit(60).all();
  parts.push('o', o.map((x) => `${x.id}:${x.s}:${x.a ?? ''}`).join(','));
  if (roles.includes('delivery_agent')) {
    const open = db.select({ id: orders.id }).from(orders).where(and(eq(orders.status, 'ReadyForPickup'), isNull(orders.deliveryAgentId))).all();
    parts.push('open', open.map((x) => x.id).sort().join(','));
    const errOpen = db.select({ id: errandRequests.id, s: errandRequests.status }).from(errandRequests).where(inArray(errandRequests.status, ['PendingQuotes', 'AwaitingAcceptance'])).all();
    parts.push('eo', errOpen.map((x) => x.id + x.s).sort().join(','));
  }

  const b = db.select({ id: bookings.id, s: bookings.status, t: bookings.startsAt }).from(bookings).where(or(eq(bookings.customerId, userId), eq(bookings.providerId, userId))).orderBy(desc(bookings.startsAt)).limit(60).all();
  parts.push('b', b.map((x) => `${x.id}:${x.s}:${+new Date(x.t as unknown as Date)}`).join(','));

  const e = db.select({ id: errandRequests.id, s: errandRequests.status }).from(errandRequests).where(or(eq(errandRequests.customerId, userId), eq(errandRequests.assignedAgentId, userId))).orderBy(desc(errandRequests.createdAt)).limit(40).all();
  parts.push('e', e.map((x) => x.id + x.s).join(','));
  const q = db.select({ id: errandQuotes.id, s: errandQuotes.status }).from(errandQuotes).where(eq(errandQuotes.agentId, userId)).orderBy(desc(errandQuotes.createdAt)).limit(40).all();
  parts.push('q', q.map((x) => x.id + x.s).join(','));

  const w = db.select({ b: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).get();
  parts.push('w', w?.b);
  const t = db.select({ l: supportTickets.lastMessageAt, s: supportTickets.status }).from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.lastMessageAt)).limit(1).get();
  parts.push('t', t ? `${+new Date(t.l as unknown as Date)}${t.s}` : '');

  const cv = db.select({ l: sql<number>`max(${conversations.lastMessageAt})`, c: sql<number>`count(*)` }).from(conversations).where(or(eq(conversations.customerId, userId), eq(conversations.providerId, userId))).get();
  parts.push('c', cv?.l, cv?.c);

  return createHash('sha1').update(JSON.stringify(parts)).digest('base64url').slice(0, 16);
}
