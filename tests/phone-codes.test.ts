/** Phone codes go by WhatsApp when TERMII_OTP_CHANNEL=whatsapp (no SMS sender name needed), else by SMS. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverPhoneCode, phoneCodesConfigured } from '@/lib/notify';

const ENV = ['TERMII_API_KEY', 'TERMII_SENDER_ID', 'TERMII_OTP_CHANNEL', 'TERMII_WHATSAPP_FROM', 'TERMII_BASE_URL'] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of ENV) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  vi.restoreAllMocks();
});

function capture() {
  const calls: { url: string; body: any }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response('{"code":"ok"}', { status: 200 });
  });
  return calls;
}

describe('phone codes', () => {
  it('sends just the code on the whatsapp_otp channel, without an SMS sender name', async () => {
    process.env.TERMII_API_KEY = 'k';
    delete process.env.TERMII_SENDER_ID;
    process.env.TERMII_OTP_CHANNEL = 'whatsapp';
    process.env.TERMII_BASE_URL = 'https://v4.api.termii.com';
    expect(phoneCodesConfigured()).toBe(true);
    const calls = capture();
    await deliverPhoneCode('+2348012345678', '123456');
    expect(calls[0].url).toBe('https://v4.api.termii.com/api/sms/send');
    expect(calls[0].body).toMatchObject({ to: '2348012345678', sms: '123456', channel: 'whatsapp_otp', type: 'plain' });
  });

  it('falls back to SMS, which needs a sender name', async () => {
    process.env.TERMII_API_KEY = 'k';
    delete process.env.TERMII_OTP_CHANNEL;
    delete process.env.TERMII_SENDER_ID;
    expect(phoneCodesConfigured()).toBe(false);
    process.env.TERMII_SENDER_ID = 'Closebuy';
    const calls = capture();
    await deliverPhoneCode('+2348012345678', '654321');
    expect(calls[0].body).toMatchObject({ from: 'Closebuy', channel: 'dnd' });
    expect(calls[0].body.sms).toContain('654321');
  });
});
