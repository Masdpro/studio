/**
 * (Copy of the website's src/lib/booking-calendar.ts; the app uses the Google Calendar link.)
 * "Add to calendar" for a booking: an .ics file (Apple, Outlook and most calendars) and a Google
 * Calendar link. Shared by the website and the API.
 */
export type CalendarBooking = { id: string; serviceName: string; with: string; startsAt: number; endsAt: number; where: string; note?: string };

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function bookingIcs(b: CalendarBooking, now = Date.now()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Closebuy//Bookings//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:booking-${b.id}@cbuyapp.com`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(b.startsAt)}`,
    `DTEND:${stamp(b.endsAt)}`,
    `SUMMARY:${esc(`${b.serviceName} with ${b.with}`)}`,
    `LOCATION:${esc(b.where)}`,
    `DESCRIPTION:${esc(`Booked on Closebuy.${b.note ? ` ${b.note}` : ''} See it at https://cbuyapp.com/bookings`)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(b.serviceName)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function googleCalendarLink(b: CalendarBooking): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${b.serviceName} with ${b.with}`,
    dates: `${stamp(b.startsAt)}/${stamp(b.endsAt)}`,
    location: b.where,
    details: 'Booked on Closebuy: https://cbuyapp.com/bookings',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
