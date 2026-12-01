import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { vendors } from '@/db/schema';
import { googleAutocomplete, googlePlace, googleRoute } from '@/lib/google-maps';
import { geocodeAddress } from '@/lib/services/geocode';
import { quoteDelivery } from '@/lib/services/delivery-quote';
import { GET as search } from '@/app/api/geocode/search/route';
import { makeVendor } from './helpers';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let fetchSpy: any;

beforeEach(() => {
  process.env.GOOGLE_MAPS_API_KEY = 'test-maps-key';
  fetchSpy = vi.spyOn(globalThis, 'fetch');
});
afterEach(() => {
  delete process.env.GOOGLE_MAPS_API_KEY;
  fetchSpy.mockRestore();
});

describe('Google Maps (when a key is set)', () => {
  it('suggests Nigerian addresses as the customer types, with a session', async () => {
    fetchSpy.mockResolvedValueOnce(json({ suggestions: [
      { placePrediction: { placeId: 'ChIJabc1234567', text: { text: '12 Herbert Macaulay Way, Yaba, Lagos, Nigeria' } } },
      { queryPrediction: { text: { text: 'herbert' } } },
    ] }));
    const out = await googleAutocomplete('12 herbert', { lat: 6.5, lng: 3.37 }, 'sess-1');
    expect(out).toEqual([{ placeId: 'ChIJabc1234567', address: '12 Herbert Macaulay Way, Yaba, Lagos' }]);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete');
    const body = JSON.parse(String(init.body));
    expect(body.includedRegionCodes).toEqual(['ng']);
    expect(body.sessionToken).toBe('sess-1');
    expect((init.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('test-maps-key');
  });

  it('looks up a picked suggestion, asking only for its address and location', async () => {
    fetchSpy.mockResolvedValueOnce(json({ formattedAddress: '12 Herbert Macaulay Way, Yaba 101245, Lagos, Nigeria', location: { latitude: 6.5095, longitude: 3.3711 } }));
    const p = await googlePlace('ChIJabc1234567', 'sess-1');
    expect(p).toEqual({ address: '12 Herbert Macaulay Way, Yaba 101245, Lagos', position: { lat: 6.5095, lng: 3.3711 } });
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['X-Goog-FieldMask']).toBe('formattedAddress,location');
    expect(await googlePlace('../../etc', 'x')).toBeNull(); // odd ids are never sent
  });

  it('places typed addresses with Google first', async () => {
    fetchSpy.mockResolvedValueOnce(json({ status: 'OK', results: [{ formatted_address: 'x', geometry: { location: { lat: 6.44, lng: 3.41 } } }] }));
    expect(await geocodeAddress('5 Unique Google St, Ikoyi')).toEqual({ lat: 6.44, lng: 3.41 });
    expect(String(fetchSpy.mock.calls[0][0])).toContain('maps.googleapis.com/maps/api/geocode');
  });

  it('prices delivery from the real riding distance, and remembers the route', async () => {
    const v = makeVendor();
    db.update(vendors).set({ latitude: 6.6001, longitude: 3.3501 }).where(eq(vendors.id, v)).run();
    fetchSpy
      .mockResolvedValueOnce(json({ status: 'OK', results: [{ formatted_address: 'x', geometry: { location: { lat: 6.5001, lng: 3.3701 } } }] }))
      .mockResolvedValueOnce(json({ routes: [{ distanceMeters: 15200, duration: '2400s' }] }));
    const q = await quoteDelivery('9 Route Test Rd, Yaba', [{ vendorId: v }]);
    expect(q.quotes[0].km).toBe(15.2);
    expect(q.quotes[0].fee).toBe(2350); // 1000 + 100 × 13.2 km, in ₦50 steps
    expect(await googleRoute({ lat: 6.6001, lng: 3.3501 }, { lat: 6.5001, lng: 3.3701 })).toEqual({ km: 15.2, minutes: 40 });
    expect(fetchSpy).toHaveBeenCalledTimes(2); // the second ask came from memory
  });

  it('falls back to driving when two-wheeler routes are not offered', async () => {
    fetchSpy.mockResolvedValueOnce(json({ routes: [] })).mockResolvedValueOnce(json({ routes: [{ distanceMeters: 4000, duration: '600s' }] }));
    expect(await googleRoute({ lat: 6.1, lng: 3.1 }, { lat: 6.2, lng: 3.2 })).toEqual({ km: 4, minutes: 10 });
  });

  it('a Google failure is never an error: the free services take over', async () => {
    fetchSpy.mockResolvedValueOnce(json({ error: 'quota' }, 429));
    expect(await googleAutocomplete('yaba', null)).toBeNull();
  });
});

describe('without a key', () => {
  it('never calls Google', async () => {
    delete process.env.GOOGLE_MAPS_API_KEY;
    fetchSpy.mockResolvedValue(json({ features: [] }));
    expect(await googleAutocomplete('yaba', null)).toBeNull();
    expect(await googleRoute({ lat: 6, lng: 3 }, { lat: 6.1, lng: 3.1 })).toBeNull();
    await search(new Request('http://t/api/geocode/search?q=yaba%20road'));
    expect(fetchSpy.mock.calls.every(([u]: unknown[]) => !String(u).includes('googleapis'))).toBe(true);
  });
});
