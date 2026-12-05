/** A shop's map pin: where orders leave from, used for distance, "near you" and delivery pricing. */

/** Nigeria, with a little margin: a pin outside this is almost certainly a mistake. */
const BOUNDS = { minLat: 4, maxLat: 14, minLng: 2.5, maxLng: 15 };

export function inNigeria(lat: number, lng: number): boolean {
  return lat >= BOUNDS.minLat && lat <= BOUNDS.maxLat && lng >= BOUNDS.minLng && lng <= BOUNDS.maxLng;
}

/**
 * Reads a pin from a request body. `undefined` = not being changed; `null` = remove the pin;
 * otherwise both coordinates, rounded to ~1 m (6 decimal places).
 */
export function parsePin(lat: unknown, lng: unknown): { pin?: { latitude: number | null; longitude: number | null } } | { error: string } {
  if (lat === undefined && lng === undefined) return {};
  if (lat === null && lng === null) return { pin: { latitude: null, longitude: null } };
  const a = typeof lat === 'number' ? lat : Number.NaN;
  const b = typeof lng === 'number' ? lng : Number.NaN;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { error: 'Drop your shop pin on the map again.' };
  if (!inNigeria(a, b)) return { error: 'Your shop pin must be in Nigeria. Move it to where your shop is.' };
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  return { pin: { latitude: round(a), longitude: round(b) } };
}

/** What the map says is at a pin (from /api/geocode/reverse). */
export type PinPlace = { address: string; street?: string; area?: string; city?: string; state?: string };

/**
 * Turns the place under a pin into a shop's street address and city, e.g.
 * "29 Lawani Street, Yaba" + "Lagos". Null when the map has no street there: then what the
 * owner typed is more precise than anything we could fill in.
 */
export function shopAddressFromPlace(p: PinPlace): { streetAddress: string; city: string } | null {
  if (!p.street) return null;
  const city = p.city || p.state || '';
  return { streetAddress: [p.street, p.area && p.area !== city ? p.area : undefined].filter(Boolean).join(', '), city };
}

/** Loosely the same address? (case, punctuation and "Street"/"St" don't matter) */
export function sameAddress(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\bstreet\b/g, 'st').replace(/\broad\b/g, 'rd').replace(/\bavenue\b/g, 'ave').replace(/[^a-z0-9]/g, '');
  return !!a && norm(a) === norm(b);
}
