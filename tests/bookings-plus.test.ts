/**
 * Deposits (40% now, the rest at the end), repeat bookings (dates held, each paid a day before),
 * messages between customers and professionals, professionals' pins, earnings and calendar files.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { bookings, notifications, serviceProviders, wallets } from '@/db/schema';
import { postEntry } from '@/lib/services/wallets';
import {
  BookingError, cancelBooking, cancelRestOfSeries, completeBooking, createBooking, createService, declineBooking, getBooking, lagosMoment,
  markNoShow, repeatStarts, runBookingJobs, saveServiceSettings,
} from '@/lib/services/bookings';
import { listedProviders, providerEarnings } from '@/lib/services/providers';
import { findThread, listConversations, readThread, sendMessage, unreadCount } from '@/lib/services/messages';
import { bookingIcs, googleCalendarLink } from '@/lib/booking-calendar';
import { makeProvider, makeUser } from './helpers';

const geo = vi.hoisted(() => ({ geocodeAddress: vi.fn() }));
vi.mock('@/lib/services/geocode', () => geo);
import { autoPinProvider } from '@/lib/services/shop-pins';

const H = 3600_000;
const MONDAY = '2030-03-04';
const NOW = lagosMoment(MONDAY, '08:00');
const at = (date: string, hhmm: string) => lagosMoment(date, hhmm);
const balance = (u: string) => db.select().from(wallets).where(eq(wallets.userId, u)).get()?.balance ?? 0;
const fund = (u: string, amount: number) => postEntry({ id: `topup:${randomUUID()}`, userId: u, type: 'funding', amount, description: 'Test top-up' });

function pro(opts: { deposit?: boolean; instant?: boolean; price?: number } = {}) {
  const provider = makeProvider();
  const allWeek: [string, string][] = [['09:00', '18:00']];
  saveServiceSettings(provider, { capacity: 1, instantBooking: opts.instant ?? true, weeklyHours: { '0': allWeek, '1': allWeek, '2': allWeek, '3': allWeek, '4': allWeek, '5': allWeek, '6': allWeek } });
  const svc = createService(provider, { name: 'Braids', price: opts.price ?? 10000, durationMin: 60, location: 'shop', deposit: opts.deposit });
  return { provider, svc };
}
function customer(amount: number) {
  const c = makeUser();
  if (amount) fund(c, amount);
  return c;
}

describe('deposits', () => {
  it('takes 40% when booking and the rest when the code is entered', async () => {
    const { provider, svc } = pro({ deposit: true });
    const c = customer(10000);
    const b = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), now: NOW });
    expect(b.paid).toBe(4000);
    expect(balance(c)).toBe(6000);
    await completeBooking(provider, b.id, b.completionCode, at('2030-03-05', '10:50'));
    expect(getBooking(b.id)).toMatchObject({ status: 'Completed', paid: 10000 });
    expect(balance(c)).toBe(0);
    expect(balance(provider)).toBe(10000);
  });

  it('asks the customer to top up if the rest isn\'t in the wallet, without using up a code try', async () => {
    const { provider, svc } = pro({ deposit: true });
    const c = customer(4000);
    const b = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), now: NOW });
    await expect(completeBooking(provider, b.id, b.completionCode, at('2030-03-05', '10:50'))).rejects.toMatchObject({ status: 402 });
    expect(getBooking(b.id)).toMatchObject({ status: 'Confirmed', codeAttempts: 0 });
    expect(db.select().from(notifications).where(eq(notifications.userId, c)).all().some((n) => n.message.includes('short of the ₦6,000'))).toBe(true);
    fund(c, 6000);
    await completeBooking(provider, b.id, b.completionCode, at('2030-03-05', '10:55'));
    expect(balance(provider)).toBe(10000);
  });

  it('refunds and no-shows work on what was actually paid', async () => {
    const { provider, svc } = pro({ deposit: true });
    const c = customer(10000);
    const b1 = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), now: NOW });
    await cancelBooking('provider', provider, b1.id, { now: NOW });
    expect(balance(c)).toBe(10000);
    const b2 = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '12:00'), now: NOW });
    await markNoShow(provider, b2.id, at('2030-03-05', '12:20'));
    expect(balance(provider)).toBe(2000); // 50% of the 4,000 deposit
    expect(balance(c)).toBe(8000);
  });
});

describe('repeat bookings', () => {
  it('works out weekly, fortnightly and monthly dates (skipping months without the day)', () => {
    const first = at('2030-01-31', '10:00');
    expect(repeatStarts(first, { every: 'week', sessions: 3 }).map((t) => new Date(t).toISOString())).toEqual(['2030-01-31T09:00:00.000Z', '2030-02-07T09:00:00.000Z', '2030-02-14T09:00:00.000Z']);
    expect(repeatStarts(first, { every: '2weeks', sessions: 2 })[1] - first).toBe(14 * 24 * H);
    // No 31st in February or April: those sessions are skipped.
    expect(repeatStarts(first, { every: 'month', sessions: 4 }).map((t) => new Date(t).toISOString().slice(0, 10))).toEqual(['2030-01-31', '2030-03-31']);
  });

  it('pays for the first now, holds the later dates, and skips ones that are taken', async () => {
    const { svc } = pro();
    const other = customer(50000);
    await createBooking({ customerId: other, serviceId: svc.id, startsAt: at('2030-03-19', '10:00'), now: NOW });
    const c = customer(10000);
    const b = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), repeat: { every: 'week', sessions: 4 }, now: NOW });
    expect(b.sessions).toBe(3);
    expect(b.skipped.map((t) => new Date(t).toISOString().slice(0, 10))).toEqual(['2030-03-19']);
    const series = db.select().from(bookings).where(eq(bookings.seriesId, b.id)).all();
    expect(series.map((x) => x.status).sort()).toEqual(['Confirmed', 'Scheduled', 'Scheduled']);
    expect(balance(c)).toBe(0); // only the first was paid
    // A held session blocks the time for others.
    await expect(createBooking({ customerId: other, serviceId: svc.id, startsAt: at('2030-03-12', '10:00'), now: NOW })).rejects.toThrow(BookingError);
  });

  it('charges each later session a day before; reminds once if short; releases it 12 hours before', async () => {
    const { provider, svc } = pro();
    const c = customer(10000);
    const b = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), repeat: { every: 'week', sessions: 3 }, now: NOW });
    const [, second, third] = db.select().from(bookings).where(eq(bookings.seriesId, b.id)).all().sort((x, y) => +x.startsAt - +y.startsAt);

    // 23 hours before the second: wallet is empty, so a reminder (once).
    await runBookingJobs(second.startsAt.getTime() - 23 * H);
    await runBookingJobs(second.startsAt.getTime() - 22 * H);
    expect(getBooking(second.id)?.status).toBe('Scheduled');
    expect(db.select().from(notifications).where(eq(notifications.userId, c)).all().filter((n) => n.message.startsWith('Top up')).length).toBe(1);
    // Topped up: taken on the next run and confirmed.
    fund(c, 10000);
    await runBookingJobs(second.startsAt.getTime() - 20 * H);
    expect(getBooking(second.id)).toMatchObject({ status: 'Confirmed', paid: 10000 });
    expect(balance(c)).toBe(0);

    // The third is never paid: released 12 hours before, nobody charged.
    await runBookingJobs(third.startsAt.getTime() - 11 * H);
    expect(getBooking(third.id)).toMatchObject({ status: 'Cancelled', cancelledBy: 'system' });
    expect(balance(provider)).toBe(0);
  });

  it('a declined first request drops the unpaid later sessions; the customer can cancel the rest', async () => {
    const { provider, svc } = pro({ instant: false });
    const c = customer(20000);
    const b = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), repeat: { every: 'week', sessions: 3 }, now: NOW });
    expect(b.status).toBe('Requested');
    await declineBooking(provider, b.id);
    expect(db.select().from(bookings).where(eq(bookings.seriesId, b.id)).all().every((x) => ['Declined', 'Cancelled'].includes(x.status))).toBe(true);
    expect(balance(c)).toBe(20000);

    const { svc: svc2 } = pro();
    const b2 = await createBooking({ customerId: c, serviceId: svc2.id, startsAt: at('2030-03-05', '10:00'), repeat: { every: 'week', sessions: 3 }, now: NOW });
    const r = await cancelRestOfSeries(c, b2.id, NOW);
    expect(r).toMatchObject({ cancelled: 3, refund: 10000 });
    expect(balance(c)).toBe(20000);
  });
});

describe('messages', () => {
  it('a customer asks before booking; the business replies; only they can read it', async () => {
    const { provider } = pro();
    const c = makeUser();
    const { conversationId } = await sendMessage(c, { providerId: provider, body: '  Do you do  knotless braids? ' });
    expect(findThread(c, { providerId: provider }).conversationId).toBe(conversationId);
    expect(unreadCount(provider)).toBe(1);
    expect(db.select().from(notifications).where(and(eq(notifications.userId, provider), eq(notifications.link, `/messages?c=${conversationId}`))).all().length).toBe(1);

    const t = readThread(provider, conversationId);
    expect(t.messages.map((m) => m.body)).toEqual(['Do you do  knotless braids?']);
    expect(unreadCount(provider)).toBe(0);
    await sendMessage(provider, { conversationId, body: 'Yes, ₦25,000.' });
    expect(listConversations(c)[0]).toMatchObject({ unread: true, withName: 'Test Studio', last: { body: 'Yes, ₦25,000.', mine: false } });

    await expect(sendMessage(makeUser(), { conversationId, body: 'hi' })).rejects.toMatchObject({ status: 404 });
    expect(() => readThread(makeUser(), conversationId)).toThrow();
    await expect(sendMessage(c, { providerId: provider, body: '   ' })).rejects.toThrow(/Write a message/);
    await expect(sendMessage(provider, { providerId: provider, body: 'me' })).rejects.toThrow(/own business/);
  });

  it('either side can message about a booking, in the same thread', async () => {
    const { provider, svc } = pro();
    const c = customer(10000);
    const b = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), now: NOW });
    const a = await sendMessage(provider, { bookingId: b.id, body: 'See you tomorrow' });
    const d = await sendMessage(c, { providerId: provider, body: 'Thanks!' });
    expect(d.conversationId).toBe(a.conversationId);
    expect(readThread(c, a.conversationId).messages[0]).toMatchObject({ bookingId: b.id, mine: false });
    await expect(sendMessage(makeUser(), { bookingId: b.id, body: 'x' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('professionals on the map', () => {
  beforeEach(() => {
    geo.geocodeAddress.mockReset();
    process.env.PIN_FROM_ADDRESS_IN_TESTS = '1';
  });
  afterEach(() => {
    delete process.env.PIN_FROM_ADDRESS_IN_TESTS;
  });

  it('pins a professional from their address and shows only a rough location publicly', async () => {
    const { provider } = pro();
    geo.geocodeAddress.mockResolvedValue({ lat: 6.512345, lng: 3.378912 });
    expect(await autoPinProvider(provider)).toBe(true);
    expect(geo.geocodeAddress).toHaveBeenCalledWith('1 Test St, Yaba, Lagos, Nigeria');
    expect(db.select().from(serviceProviders).where(eq(serviceProviders.id, provider)).get()).toMatchObject({ latitude: 6.512345, longitude: 3.378912 });
    expect(listedProviders(NOW).find((p) => p.id === provider)?.near).toEqual({ lat: 6.51, lng: 3.38 });
    expect(await autoPinProvider(provider)).toBe(false); // a pin is never moved
  });
});

describe('earnings and calendar', () => {
  it('adds up what a professional was paid, per service, and what is held for upcoming jobs', async () => {
    const { provider, svc } = pro();
    const c = customer(30000);
    const done = await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-05', '10:00'), now: NOW });
    await completeBooking(provider, done.id, done.completionCode, at('2030-03-05', '10:50'));
    await createBooking({ customerId: c, serviceId: svc.id, startsAt: at('2030-03-06', '10:00'), now: NOW });
    // Wallet entries are stamped with the real time, so look back from now.
    const e = providerEarnings(provider, 30);
    expect(e).toMatchObject({ earned: 10000, jobs: 1, held: 10000, upcomingJobs: 1 });
    expect(e.byService).toEqual([{ name: 'Braids', jobs: 1, earned: 10000 }]);
    expect(e.byDay).toHaveLength(30);
  });

  it('makes a calendar file and a Google Calendar link', () => {
    const b = { id: 'abc', serviceName: 'Braids, long', with: 'Ada; Studio', startsAt: Date.UTC(2030, 2, 5, 9), endsAt: Date.UTC(2030, 2, 5, 10), where: '3 Allen Ave, Ikeja' };
    const ics = bookingIcs(b, Date.UTC(2030, 0, 1));
    expect(ics).toContain('DTSTART:20300305T090000Z');
    expect(ics).toContain('SUMMARY:Braids\\, long with Ada\\; Studio');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
    expect(googleCalendarLink(b)).toContain('dates=20300305T090000Z%2F20300305T100000Z');
  });
});
