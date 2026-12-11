/**
 * Help & support chats: each chat is its own conversation with its own history, opens with an automatic
 * reply, and closes 30 minutes after the team's last reply if the customer goes quiet (reminder at 25).
 */
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { notifications } from '@/db/schema';
import {
  adminReplies, autoReply, caseNumber, CLOSE_AFTER_MS, CLOSED_NOTE, customerWrites, myCases, myTicket,
  REMIND_AFTER_MS, REMINDER, runSupportTimeouts, setStatus, unreadReplies,
} from '@/lib/services/support';
import { makeUser } from './helpers';

const later = (ms: number) => Date.now() + ms;
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('support chats', () => {
  it('opens a chat with an automatic reply, and keeps each chat’s history separate', async () => {
    const u = makeUser();
    const first = await customerWrites(u, { body: 'My order has not arrived' });
    expect(first.messages!.map((m) => m.sender)).toEqual(['user', 'ai']);
    expect(first.messages![1].body).toBe(autoReply(caseNumber(first.ticket!.id)));
    expect(unreadReplies(u)).toBe(0); // the automatic reply is shown straight away, not a "new reply"

    const more = await customerWrites(u, { body: 'It was due yesterday', ticketId: first.ticket!.id });
    expect(more.ticket!.id).toBe(first.ticket!.id);

    setStatus(first.ticket!.id, 'closed');
    await expect(customerWrites(u, { body: 'Hello?', ticketId: first.ticket!.id })).rejects.toThrow(/closed/);
    const second = await customerWrites(u, { body: 'A new problem' });
    expect(second.ticket!.id).not.toBe(first.ticket!.id);
    expect(second.messages!.map((m) => m.body)).toEqual(['A new problem', autoReply(caseNumber(second.ticket!.id))]);

    const cases = myCases(u);
    expect(cases.map((c) => c.id)).toEqual([second.ticket!.id, first.ticket!.id]);
    expect(cases.map((c) => c.status)).toEqual(['open', 'closed']);
    expect(myTicket(u, first.ticket!.id).messages!.map((m) => m.body)).toEqual(['My order has not arrived', autoReply(caseNumber(first.ticket!.id)), 'It was due yesterday']);
    expect(myTicket(u).ticket!.id).toBe(second.ticket!.id); // the open chat
    expect(() => myTicket(makeUser(), first.ticket!.id)).toThrow(/not found/);
  });

  it('reminds the customer at 25 minutes and closes the chat at 30 after the team’s last reply', async () => {
    const u = makeUser();
    const admin = makeUser({ role: 'admin' });
    const t = await customerWrites(u, { body: 'Hello' });
    const id = t.ticket!.id;

    // Waiting on the team: never closed.
    await runSupportTimeouts(later(CLOSE_AFTER_MS * 3));
    expect(myCases(u)[0].status).toBe('open');

    await tick();
    await adminReplies(admin, id, 'Hi, how can we help?');
    expect(unreadReplies(u)).toBe(1);

    expect(await runSupportTimeouts(later(REMIND_AFTER_MS - 60_000))).toEqual({ reminded: 0, closed: 0 });
    expect(await runSupportTimeouts(later(REMIND_AFTER_MS + 1000))).toEqual({ reminded: 1, closed: 0 });
    expect(await runSupportTimeouts(later(REMIND_AFTER_MS + 2000))).toEqual({ reminded: 0, closed: 0 }); // only once
    const n = db.select().from(notifications).where(eq(notifications.userId, u)).all();
    expect(n.some((x) => x.message.includes(REMINDER) && x.link === `/support?t=${id}`)).toBe(true);

    expect(await runSupportTimeouts(later(CLOSE_AFTER_MS + 1000))).toEqual({ reminded: 0, closed: 1 });
    const closed = myTicket(u, id);
    expect(closed.ticket!.status).toBe('closed');
    expect(closed.messages!.slice(-2).map((m) => m.body)).toEqual([REMINDER, CLOSED_NOTE]);
    expect(myTicket(u).ticket).toBeNull(); // nothing open: the next message starts a new chat
  });

  it('does not close a chat when the customer answered the team', async () => {
    const u = makeUser();
    const admin = makeUser({ role: 'admin' });
    const t = await customerWrites(u, { body: 'Hello' });
    await tick();
    await adminReplies(admin, t.ticket!.id, 'What is your order number?');
    await tick();
    await customerWrites(u, { body: 'It is 1234', ticketId: t.ticket!.id });
    expect(await runSupportTimeouts(later(CLOSE_AFTER_MS * 2))).toEqual({ reminded: 0, closed: 0 });
  });

  it('opening a chat marks the team’s replies read; the list does not', async () => {
    const u = makeUser();
    const admin = makeUser({ role: 'admin' });
    const t = await customerWrites(u, { body: 'Hello' });
    await tick();
    await adminReplies(admin, t.ticket!.id, 'Hi!');
    expect(myCases(u)[0].unread).toBe(1);
    expect(unreadReplies(u)).toBe(1);
    myTicket(u, t.ticket!.id);
    expect(unreadReplies(u)).toBe(0);
  });
});
