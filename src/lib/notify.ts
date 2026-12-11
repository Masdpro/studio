/**
 * Outgoing email and SMS.
 *
 * - Email goes through Resend when RESEND_API_KEY and EMAIL_FROM are set.
 * - SMS goes through Termii when TERMII_API_KEY and TERMII_SENDER_ID are set.
 * - Otherwise (development) the message is printed in the server terminal.
 *
 * A failed send is logged, never thrown, so a provider outage can't break
 * sign-up or checkout; the user can ask for a new link/code.
 */
import type { EmailContent } from '@/lib/email-template';
import { log } from '@/lib/log';

export async function sendEmail(to: string, subject: string, content: string | EmailContent): Promise<void> {
  const { text: body, html } = typeof content === 'string' ? { text: content, html: undefined } : content;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM; // e.g. "Closebuy <no-reply@closebuy.ng>" (domain verified in Resend)
  if (!key || !from) {
    console.log(`\n[email → ${to}] ${subject}\n${body}\n`); // development only: no email service
    return;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text: body, ...(html ? { html } : {}) }),
    });
    if (!res.ok) log.error('Resend refused an email', { area: 'email', to: maskEmail(to), subject, status: res.status, response: (await res.text()).slice(0, 300) });
  } catch (err) {
    log.error('Could not reach Resend', { area: 'email', to: maskEmail(to), subject, err });
  }
}

/**
 * How phone codes are delivered: 'whatsapp' (Termii's WhatsApp code route, which must be switched on for
 * the account by Termii's support, and doesn't need an approved SMS sender name) or 'sms' (the default).
 */
export const otpChannel = (): 'whatsapp' | 'sms' => (process.env.TERMII_OTP_CHANNEL?.trim().toLowerCase() === 'whatsapp' ? 'whatsapp' : 'sms');

/** True when phone codes can actually be sent: a Termii key, plus a sender name for SMS (WhatsApp needs none). */
export const phoneCodesConfigured = () =>
  !!process.env.TERMII_API_KEY && (otpChannel() === 'whatsapp' || !!process.env.TERMII_SENDER_ID);

/** Sends a one-time code to a phone: by WhatsApp when TERMII_OTP_CHANNEL=whatsapp, otherwise by SMS. */
export async function deliverPhoneCode(to: string, code: string): Promise<void> {
  if (otpChannel() !== 'whatsapp') return sendSms(to, `Your Closebuy verification code is ${code}. It expires in 10 minutes.`);
  const key = process.env.TERMII_API_KEY;
  if (!key) {
    console.log(`\n[whatsapp → ${to}] code ${code}\n`); // development only: no Termii key
    return;
  }
  const base = (process.env.TERMII_BASE_URL ?? 'https://api.ng.termii.com').replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        to: to.replace(/^\+/, ''),
        // For WhatsApp, "from" is the WhatsApp device name Termii gives the account (falls back to the SMS sender name).
        from: process.env.TERMII_WHATSAPP_FROM || process.env.TERMII_SENDER_ID || 'Closebuy',
        sms: code, // the code only: Termii wraps it in its approved WhatsApp code message
        type: 'plain',
        channel: 'whatsapp_otp',
      }),
    });
    if (!res.ok) log.error('Termii refused a WhatsApp code', { area: 'sms', to: maskPhone(to), status: res.status, response: (await res.text()).slice(0, 300) });
  } catch (err) {
    log.error('Could not reach Termii', { area: 'sms', to: maskPhone(to), err });
  }
}

export async function sendSms(to: string, body: string): Promise<void> {
  const key = process.env.TERMII_API_KEY;
  const sender = process.env.TERMII_SENDER_ID; // approved sender ID, 3–11 characters
  if (!key || !sender) {
    console.log(`\n[sms → ${to}] ${body}\n`); // development only: no SMS service
    return;
  }
  // Termii shows each account its own API address on the dashboard; set TERMII_BASE_URL to it.
  const base = (process.env.TERMII_BASE_URL ?? 'https://api.ng.termii.com').replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        to: to.replace(/^\+/, ''), // Termii wants 234XXXXXXXXXX, no plus sign
        from: sender,
        sms: body,
        type: 'plain',
        // "dnd" reaches numbers on Do-Not-Disturb and is the route Termii recommends for codes; it must be enabled on the account.
        channel: process.env.TERMII_CHANNEL ?? 'dnd',
      }),
    });
    if (!res.ok) log.error('Termii refused an SMS', { area: 'sms', to: maskPhone(to), status: res.status, response: (await res.text()).slice(0, 300) });
  } catch (err) {
    log.error('Could not reach Termii', { area: 'sms', to: maskPhone(to), err });
  }
}

/** Logs keep enough to recognise the person without storing full contact details. */
const maskEmail = (e: string) => e.replace(/^(.).*?(@.*)$/, '$1***$2');
const maskPhone = (p: string) => p.replace(/^(\+?\d{3}).*(\d{3})$/, '$1****$2');

export const isProduction = process.env.NODE_ENV === 'production';

// Dev links/codes are returned to the browser only when not in production AND EXPOSE_DEV_CODES=true.
export const exposeDevCodes = !isProduction && process.env.EXPOSE_DEV_CODES === 'true';
