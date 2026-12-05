import { defineMachine } from './machine';

export type BookingStatus = 'Scheduled' | 'Requested' | 'Confirmed' | 'Completed' | 'Declined' | 'Expired' | 'Cancelled' | 'NoShow';

/** Who is making the move. */
export type BookingActor = 'customer' | 'provider' | 'admin';

export const bookingMachine = defineMachine<BookingStatus, BookingActor>({
  name: 'Booking',
  description: 'A customer booking a provider\'s service for a time slot. Paid upfront from the wallet (in full, or a 40% deposit with the rest at the end) and held by Closebuy until the job is done. Repeat bookings reserve later dates now and pay for each one a day before.',
  storedIn: 'bookings.status',
  initial: ['Requested', 'Confirmed', 'Scheduled'],
  states: {
    Scheduled: { meaning: 'A later session of a repeat booking: the time is held, and it is paid from the wallet 24 hours before. Released if still unpaid 12 hours before.' },
    Requested: { meaning: 'Paid and waiting for the provider to accept (providers who approve each booking). Lapses after 4 hours, or 1 hour before the slot.' },
    Confirmed: { meaning: 'The slot is booked. The customer has a 4-digit code to give the provider when the job is done.' },
    Completed: { meaning: 'The provider entered the customer\'s code (any rest after a deposit is taken from the wallet then). The provider is paid.', final: true },
    Declined: { meaning: 'The provider turned the request down. Refunded in full.', final: true },
    Expired: { meaning: 'The provider didn\'t answer in time. Refunded in full.', final: true },
    Cancelled: { meaning: 'Cancelled. Full refund, except a customer cancelling within 24 hours of the slot: the provider keeps 50% of what was paid.', final: true },
    NoShow: { meaning: 'The customer didn\'t turn up. The provider keeps 50% of what was paid; the rest is refunded.', final: true },
  },
  transitions: [
    { from: 'Scheduled', to: 'Confirmed', event: 'paid from the wallet 24 hours before (timer)', checkedElsewhere: ['enough in the wallet'] },
    { from: 'Scheduled', to: 'Requested', event: 'paid, waiting for a provider who approves each booking (timer)', checkedElsewhere: ['enough in the wallet'] },
    { from: 'Scheduled', to: 'Cancelled', event: 'not paid 12 hours before (timer), or cancelled by the customer, provider or support', by: ['customer', 'provider', 'admin'] },
    { from: 'Requested', to: 'Confirmed', event: 'provider accepts the request', by: ['provider'], checkedElsewhere: ['the slot is still free'] },
    { from: 'Requested', to: 'Declined', event: 'provider declines the request', by: ['provider'] },
    { from: 'Requested', to: 'Expired', event: 'the provider didn\'t answer in time (timer)' },
    { from: ['Requested', 'Confirmed'], to: 'Cancelled', event: 'customer cancels (free until 24 hours before)', by: ['customer'] },
    { from: 'Confirmed', to: 'Cancelled', event: 'provider cancels (full refund)', by: ['provider'] },
    { from: 'Confirmed', to: 'Completed', event: 'provider enters the customer\'s code', by: ['provider'], checkedElsewhere: ['correct code (5 tries)', 'from 30 minutes before the start'] },
    { from: 'Confirmed', to: 'NoShow', event: 'provider marks the customer as a no-show', by: ['provider'], checkedElsewhere: ['at least 15 minutes after the start'] },
    { from: ['Requested', 'Confirmed'], to: 'Cancelled', event: 'support cancels with a reason (refunds in full)', by: ['admin'] },
    { from: 'Confirmed', to: 'Completed', event: 'support settles a finished job the provider couldn\'t close (pays the provider)', by: ['admin'] },
  ],
});

/** Bookings that hold a slot. */
export const BOOKING_ACTIVE: readonly BookingStatus[] = ['Scheduled', 'Requested', 'Confirmed'];
