// Copy of src/lib/vendor-search.ts (the website), so the app finds shops near a place the same way.
import { distanceKm } from './distance';
import type { Branch as VendorBranch, Vendor } from './types';

/**
 * How far out "near this address" looks. It starts close and widens one step at a time until there
 * are at least MIN_NEARBY_SHOPS shops, so a busy area shows only what is really close and a quiet one
 * still shows something. Straight-line km from the nearest pin (main shop or any branch).
 */
export const NEARBY_STEPS_KM = [3, 5, 10, 20] as const;
export const MIN_NEARBY_SHOPS = 6;

export type Coords = { latitude: number; longitude: number };
export type LocationFilter = { value: string; all: string; current: string; coords: Coords | null; address?: string | null };

const STREET_TYPES: Record<string, string> = {
  street: 'st', st: 'st', road: 'rd', rd: 'rd', avenue: 'ave', ave: 'ave', av: 'ave', close: 'cl', cl: 'cl',
  crescent: 'cres', cres: 'cres', way: 'way', lane: 'ln', ln: 'ln', drive: 'dr', dr: 'dr', estate: 'est', est: 'est',
};
const TYPE_RE = new RegExp(`\\b([a-z][a-z'-]*(?:\\s+[a-z][a-z'-]*)?)\\s+(${Object.keys(STREET_TYPES).join('|')})\\b`, 'g');

/** Street names in an address, normalised ("29/31 Lawani Street, Yaba" → ["lawani st"]). */
export function streetNames(address: string | null | undefined): string[] {
  const text = (address ?? '').toLowerCase().replace(/[.,;]/g, ' ').replace(/\d+[a-z]?(\/\d+[a-z]?)?/g, ' ').replace(/\s+/g, ' ');
  const out = new Set<string>();
  for (const m of text.matchAll(TYPE_RE)) {
    const words = m[1].split(' ');
    // "off lawani" / "along lawani": keep only the name itself; also keep the last word alone so
    // "onike lawani st" still matches "lawani st".
    const name = words.filter((w) => !['off', 'along', 'by', 'at', 'no'].includes(w)).join(' ');
    if (name) out.add(`${name} ${STREET_TYPES[m[2]]}`);
    out.add(`${words[words.length - 1]} ${STREET_TYPES[m[2]]}`);
  }
  return [...out];
}

/** Every place a vendor trades from: its main address plus any branches. */
export function vendorPlaces(v: Vendor, branches: VendorBranch[]) {
  return [
    { locationTag: v.locationTag, latitude: v.latitude, longitude: v.longitude, text: [v.businessName, v.city, v.streetAddress, v.locationTag] },
    ...branches.map((b) => ({ locationTag: b.locationTag, latitude: b.latitude, longitude: b.longitude, text: [b.name, b.city, b.streetAddress, b.locationTag] })),
  ];
}

/** Does the vendor (main address or any branch) match the free-text query? */
export function vendorMatchesQuery(v: Vendor, branches: VendorBranch[], q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return vendorPlaces(v, branches).some((p) => p.text.some((t) => t && t.toLowerCase().includes(needle)));
}

const pinned = (lat: unknown, lng: unknown) =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

/** Km from `at` to the vendor's nearest pinned location, or null if it has no pin. */
export function nearestKm(v: Vendor, branches: VendorBranch[], at: Coords): number | null {
  let best: number | null = null;
  for (const p of vendorPlaces(v, branches)) {
    if (!pinned(p.latitude, p.longitude)) continue;
    const km = distanceKm({ lat: at.latitude, lng: at.longitude }, { lat: p.latitude as number, lng: p.longitude as number });
    if (best === null || km < best) best = km;
  }
  return best;
}

/**
 * Which vendors match the location filter.
 * - `ids` null means every vendor (no filter, or an address we couldn't place on the map).
 * - `km` is each pinned vendor's distance from the chosen point (empty for an area filter).
 * - `radiusKm` is how far out the near-me search had to look (null for an area filter).
 */
export function vendorsInLocation(vendors: Vendor[], branchesByVendor: Map<string, VendorBranch[]>, f: LocationFilter) {
  const km = new Map<string, number>();
  if (f.value === f.all) return { ids: null, km, radiusKm: null };
  if (f.value === f.current) {
    if (!f.coords) return { ids: null, km, radiusKm: null };
    // Shops that haven't dropped a map pin can't be measured, but one on the same street as the
    // shopper is obviously near: match those by street name so they aren't left out.
    const mine = new Set(streetNames(f.address));
    const sameStreet = new Set<string>();
    for (const v of vendors) {
      const branches = branchesByVendor.get(v.id) ?? [];
      const d = nearestKm(v, branches, f.coords);
      if (d !== null) km.set(v.id, d);
      else if (mine.size && vendorPlaces(v, branches).some((p) => streetNames(p.text[2]).some((s) => mine.has(s)))) sameStreet.add(v.id);
    }
    const sorted = [...km.values()];
    const radiusKm = NEARBY_STEPS_KM.find((r) => sorted.filter((d) => d <= r).length + sameStreet.size >= MIN_NEARBY_SHOPS) ?? NEARBY_STEPS_KM[NEARBY_STEPS_KM.length - 1];
    const ids = new Set([...km].filter(([, d]) => d <= radiusKm).map(([id]) => id));
    for (const id of sameStreet) {
      ids.add(id);
      km.set(id, 0); // same street: list with the closest
    }
    return { ids, km, radiusKm };
  }
  const ids = new Set(vendors.filter((v) => vendorPlaces(v, branchesByVendor.get(v.id) ?? []).some((p) => p.locationTag === f.value)).map((v) => v.id));
  return { ids, km, radiusKm: null };
}
