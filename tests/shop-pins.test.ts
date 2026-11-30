import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { vendors } from '@/db/schema';

const geo = vi.hoisted(() => ({ geocodeAddress: vi.fn() }));
vi.mock('@/lib/services/geocode', () => geo);

import { quoteDelivery } from '@/lib/services/delivery-quote';
import { POST as saveProfile } from '@/app/api/vendor/profile/route';
import { parsePin } from '@/lib/shop-pin';
import { formatDistance, shopDistances } from '@/lib/shop-distance';
import { jsonRequest, makeVendor, signInAs } from './helpers';

const YABA = { lat: 6.5095, lng: 3.3711 };
const pinVendor = (id: string, p: { lat: number; lng: number } | null) =>
  db.update(vendors).set({ latitude: p?.lat ?? null, longitude: p?.lng ?? null }).where(eq(vendors.id, id)).run();

describe('delivery priced from the shop pin', () => {
  beforeEach(() => geo.geocodeAddress.mockReset());

  it('charges by distance when the shop has a pin and the address is found', async () => {
    const near = makeVendor(); const far = makeVendor();
    pinVendor(near, { lat: 6.512, lng: 3.372 }); // ~0.3 km
    pinVendor(far, { lat: 6.6, lng: 3.45 }); // ~13 km
    geo.geocodeAddress.mockResolvedValue(YABA);
    const q = await quoteDelivery('12 Herbert Macaulay Way, Yaba', [{ vendorId: near }, { vendorId: far }]);
    expect(q.located).toBe(true);
    expect(q.quotes[0].fee).toBe(1000);
    expect(q.quotes[1].fee).toBeGreaterThan(1000);
    expect(q.quotes[1].fee).toBeLessThanOrEqual(2500);
    expect(q.quotes[1].km).toBeGreaterThan(10);
  });

  it('is the standard ₦1,000 for a shop without a pin, never the cap or a street-address guess', async () => {
    const v = makeVendor();
    geo.geocodeAddress.mockResolvedValue(YABA);
    const q = await quoteDelivery('12 Herbert Macaulay Way, Yaba', [{ vendorId: v }]);
    expect(q.quotes[0]).toEqual({ vendorId: v, fee: 1000, km: null });
    expect(geo.geocodeAddress).toHaveBeenCalledTimes(1); // only the customer's address was looked up
  });

  it("is ₦1,000 when the customer's address can't be found", async () => {
    const v = makeVendor();
    pinVendor(v, { lat: 6.6, lng: 3.45 });
    geo.geocodeAddress.mockResolvedValue(null);
    const q = await quoteDelivery('somewhere vague', [{ vendorId: v }]);
    expect(q.located).toBe(false);
    expect(q.quotes[0].fee).toBe(1000);
  });
});

describe('saving a shop pin', () => {
  it('accepts a pin in Nigeria, rounded, and can remove it', async () => {
    const v = makeVendor(); signInAs(v);
    expect((await saveProfile(jsonRequest('POST', { latitude: 6.5095123456, longitude: 3.3711987654 }))).status).toBe(200);
    let row = db.select().from(vendors).where(eq(vendors.id, v)).get()!;
    expect([row.latitude, row.longitude]).toEqual([6.509512, 3.371199]);
    await saveProfile(jsonRequest('POST', { latitude: null, longitude: null }));
    row = db.select().from(vendors).where(eq(vendors.id, v)).get()!;
    expect(row.latitude).toBeNull();
  });

  it('refuses pins outside Nigeria, half pins and text', async () => {
    const v = makeVendor(); signInAs(v);
    for (const body of [{ latitude: 51.5, longitude: -0.12 }, { latitude: 6.5 }, { latitude: '6.5', longitude: '3.3' }]) {
      expect((await saveProfile(jsonRequest('POST', body))).status, JSON.stringify(body)).toBe(400);
    }
    expect(parsePin(undefined, undefined)).toEqual({});
  });
});

describe('distance shown to shoppers', () => {
  it('uses the nearest of a shop and its branches, and skips shops without a pin', () => {
    const d = shopDistances(YABA, [
      { id: 'pinned', latitude: 6.6, longitude: 3.45 },
      { id: 'branchy', latitude: 6.6, longitude: 3.45 },
      { id: 'nopin' },
    ], new Map([['branchy', [{ latitude: 6.511, longitude: 3.372 }]]]));
    expect(d.get('pinned')!).toBeGreaterThan(10);
    expect(d.get('branchy')!).toBeLessThan(0.5);
    expect(d.has('nopin')).toBe(false);
  });

  it('reads naturally', () => {
    expect(formatDistance(0.012)).toBe('50 m');
    expect(formatDistance(0.43)).toBe('450 m');
    expect(formatDistance(1.24)).toBe('1.2 km');
    expect(formatDistance(18.4)).toBe('18 km');
  });
});
