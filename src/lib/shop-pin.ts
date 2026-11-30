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
