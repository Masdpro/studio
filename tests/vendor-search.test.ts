import { describe, expect, it } from 'vitest';
import { MIN_NEARBY_SHOPS, nearestKm, streetNames, vendorsInLocation, type LocationFilter } from '@/lib/vendor-search';
import type { Vendor, VendorBranch } from '@/lib/types';

// Around Ikeja, Lagos. 0.009 degrees of latitude is about 1 km.
const HOME = { latitude: 6.6, longitude: 3.35 };
const KM = 0.009;
const shop = (id: string, kmNorth: number | null, tag = 'Ikeja'): Vendor =>
  ({ id, businessName: id, locationTag: tag, latitude: kmNorth === null ? undefined : HOME.latitude + kmNorth * KM, longitude: kmNorth === null ? undefined : HOME.longitude, streetAddress: '', city: '', country: 'Nigeria', contactEmail: '', phone: '' }) as unknown as Vendor;
const near = (coords = HOME): LocationFilter => ({ value: 'me', all: 'all', current: 'me', coords });

describe('vendors near an address', () => {
  it('measures real distance (a shop 5 km east is not treated as 5 km away diagonally)', () => {
    const v = { ...shop('east', 0), longitude: HOME.longitude + 0.045, latitude: HOME.latitude + 0.045 } as Vendor;
    // The old square box (±0.05°) let this ~7 km diagonal shop through as "near".
    expect(nearestKm(v, [], HOME)!).toBeGreaterThan(6.5);
  });

  it('uses the nearest branch', () => {
    const v = shop('far', 30);
    const branch = { vendorId: 'far', latitude: HOME.latitude + KM, longitude: HOME.longitude, locationTag: 'Ikeja' } as VendorBranch;
    expect(nearestKm(v, [branch], HOME)!).toBeCloseTo(1, 0);
  });

  it('keeps it tight where there are plenty of shops, and widens where there are few', () => {
    const busy = Array.from({ length: MIN_NEARBY_SHOPS }, (_, i) => shop(`s${i}`, 0.5 + i * 0.3)).concat(shop('far', 8));
    const r1 = vendorsInLocation(busy, new Map(), near());
    expect(r1.radiusKm).toBe(3);
    expect(r1.ids!.has('far')).toBe(false);

    const quiet = [shop('a', 4), shop('b', 9), shop('c', 15), shop('d', 40)];
    const r2 = vendorsInLocation(quiet, new Map(), near());
    expect(r2.radiusKm).toBe(20);
    expect([...r2.ids!].sort()).toEqual(['a', 'b', 'c']);
  });

  it('leaves out shops without a pin, and shows everything when the address has no coordinates', () => {
    const vs = [shop('pinned', 1), shop('nopin', null)];
    expect([...vendorsInLocation(vs, new Map(), near()).ids!]).toEqual(['pinned']);
    expect(vendorsInLocation(vs, new Map(), { ...near(), coords: null }).ids).toBeNull();
  });

  it('filters by area tag, including branches', () => {
    const vs = [shop('a', 1, 'Ikeja'), shop('b', 1, 'Lekki')];
    const branches = new Map([['b', [{ vendorId: 'b', locationTag: 'Ikeja' } as VendorBranch]]]);
    expect([...vendorsInLocation(vs, branches, { value: 'Ikeja', all: 'all', current: 'me', coords: null }).ids!].sort()).toEqual(['a', 'b']);
    expect(vendorsInLocation(vs, branches, { value: 'all', all: 'all', current: 'me', coords: null }).ids).toBeNull();
  });

  it('still finds a shop without a map pin on the shopper’s own street', () => {
    expect(streetNames('29/31 Lawani Street onike,yaba Lagos.')).toContain('lawani st');
    expect(streetNames('Lawani St, Yaba, Lagos 101245, Nigeria')).toContain('lawani st');
    const bakery = { ...shop('bakery', null), streetAddress: '29/31 Lawani Street onike,yaba Lagos.' } as Vendor;
    const other = { ...shop('other', null), streetAddress: '39, Ikorodu, Lagos' } as Vendor;
    const r = vendorsInLocation([bakery, other, shop('pinned', 25)], new Map(), { ...near(), address: '12 Lawani St, Yaba, Lagos, Nigeria' });
    expect([...r.ids!]).toEqual(['bakery']);
    expect(r.km.get('bakery')).toBe(0);
    // Without the address text there's nothing to go on.
    expect([...vendorsInLocation([bakery], new Map(), near()).ids!]).toEqual([]);
  });
});
