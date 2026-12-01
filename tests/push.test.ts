import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { pushTokens } from '@/db/schema';
import { DELETE, POST } from '@/app/api/mobile/push-token/route';
import { createNotification } from '@/lib/services/notifications';
import { hasPushDevice, isExpoPushToken, pushNotification, savePushToken } from '@/lib/services/push';
import { jsonRequest, makeUser, signInAs } from './helpers';

const tok = (s: string) => `ExponentPushToken[${s.padEnd(22, 'x')}]`;
const tokensOf = (userId: string) => db.select().from(pushTokens).where(eq(pushTokens.userId, userId)).all().map((r) => r.token);
const flush = () => new Promise((r) => setTimeout(r, 10));

describe('registering phones for push', () => {
  it('only accepts Expo push tokens from a signed-in account', async () => {
    signInAs(null);
    expect((await POST(jsonRequest('POST', { token: tok('a1'), platform: 'android' }))).status).toBe(401);
    const u = makeUser();
    signInAs(u);
    expect((await POST(jsonRequest('POST', { token: 'not-a-token', platform: 'android' }))).status).toBe(400);
    expect((await POST(jsonRequest('POST', { token: tok('a1'), platform: 'windows' }))).status).toBe(400);
    expect((await POST(jsonRequest('POST', { token: tok('a1'), platform: 'android' }))).status).toBe(200);
    expect(tokensOf(u)).toEqual([tok('a1')]);
    expect(isExpoPushToken('ExpoPushToken[abcdefghijklmnop]')).toBe(true);
  });

  it('moves a phone to whoever signs in on it, and only its owner can remove it', async () => {
    const a = makeUser(), b = makeUser();
    savePushToken(a, tok('shared'), 'ios');
    savePushToken(b, tok('shared'), 'ios');
    expect(tokensOf(a)).toEqual([]);
    expect(tokensOf(b)).toEqual([tok('shared')]);
    signInAs(a);
    await DELETE(jsonRequest('DELETE', { token: tok('shared') }));
    expect(hasPushDevice(b)).toBe(true);
    signInAs(b);
    await DELETE(jsonRequest('DELETE', { token: tok('shared') }));
    expect(hasPushDevice(b)).toBe(false);
  });

  it('keeps at most 10 phones per account', () => {
    const u = makeUser();
    for (let i = 0; i < 12; i++) savePushToken(u, tok(`many${i}`), 'android');
    expect(tokensOf(u)).toHaveLength(10);
  });
});

describe('sending push notifications', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    process.env.PUSH_IN_TESTS = '1';
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    delete process.env.PUSH_IN_TESTS;
    vi.unstubAllGlobals();
  });

  it('sends every notification to each of the account’s phones, with the link', async () => {
    const u = makeUser();
    savePushToken(u, tok('p1'), 'android');
    savePushToken(u, tok('p2'), 'ios');
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: [{ status: 'ok' }, { status: 'ok' }] })));
    await createNotification({ userId: u, message: 'You have a new order.', category: 'Activity', link: '/vendor/orders' });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const sent = JSON.parse(init.body);
    expect(sent.map((m: any) => m.to).sort()).toEqual([tok('p1'), tok('p2')].sort());
    expect(sent[0]).toMatchObject({ title: 'Closebuy', body: 'You have a new order.', data: { link: '/vendor/orders' } });
  });

  it('forgets phones that uninstalled the app, and never throws', async () => {
    const u = makeUser();
    savePushToken(u, tok('gone'), 'android');
    savePushToken(u, tok('kept'), 'android');
    const order = tokensOf(u);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: order.map((t) => (t === tok('gone') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok' })) })),
    );
    await pushNotification(u, 'Hello');
    expect(tokensOf(u)).toEqual([tok('kept')]);
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(pushNotification(u, 'Hello')).resolves.toBeUndefined();
  });

  it('sends nothing to an account without a phone', async () => {
    await pushNotification(makeUser(), 'Hello');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('product videos from phones', async () => {
  const { detectVideoExtension } = await import('@/lib/uploads');
  const box = (brand: string, body: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftyp'), Buffer.from(brand), Buffer.from(body)]);
  it('accepts MP4, WebM and an iPhone .mov holding H.264, but not HEVC', () => {
    expect(detectVideoExtension(box('isom', 'avc1'))).toBe('mp4');
    expect(detectVideoExtension(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('webm');
    expect(detectVideoExtension(box('qt  ', '....moov....avc1....'))).toBe('mp4');
    expect(detectVideoExtension(box('qt  ', '....moov....hvc1....'))).toBeNull();
    expect(detectVideoExtension(box('qt  ', '....moov....'))).toBeNull();
    expect(detectVideoExtension(Buffer.from('not a video at all'))).toBeNull();
  });
});

describe('quick add product lists for the app', async () => {
  const { GET } = await import('@/app/api/vendor/catalog/route');
  const { makeVendor } = await import('./helpers');
  it('only shops can load them', async () => {
    signInAs(makeUser());
    expect((await GET()).status).toBe(401);
    signInAs(makeVendor());
    const { types } = await (await GET()).json();
    expect(types.length).toBeGreaterThan(5);
    expect(types[0].groups[0].items[0]).toHaveProperty('name');
  });
});
