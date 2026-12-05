/**
 * Google Maps Platform, used when GOOGLE_MAPS_API_KEY is set on the server (it never reaches the
 * browser). Every function returns null on any problem — no key, quota reached, network error —
 * so callers fall back to the free OpenStreetMap services and nothing breaks.
 *
 * APIs used (enable each in the Google Cloud console): Places API (New), Geocoding API, Routes API.
 */
import type { LatLng } from '@/lib/delivery-fee';
import { log } from '@/lib/log';

export const googleMapsKey = () => process.env.GOOGLE_MAPS_API_KEY?.trim() || null;
export const hasGoogleMaps = () => !!googleMapsKey();

const TIMEOUT_MS = 6000;

async function call<T>(url: string, init: RequestInit & { what: string }): Promise<T | null> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      log.warn('Google Maps request failed', { area: 'maps', what: init.what, status: res.status, response: (await res.text()).slice(0, 200) });
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    log.warn('Could not reach Google Maps', { area: 'maps', what: init.what, err });
    return null;
  }
}

/** Lagos, used to bias results when we don't know where the customer is. */
const LAGOS: LatLng = { lat: 6.5244, lng: 3.3792 };

export type GoogleSuggestion = { address: string; placeId: string };

/**
 * Address suggestions as the customer types (Places Autocomplete, Nigeria only, nearest first).
 * Pass the same `sessionToken` to googlePlace when one is picked: Google then bills the typing and
 * the pick together as one session.
 */
export async function googleAutocomplete(input: string, near: LatLng | null, sessionToken?: string): Promise<GoogleSuggestion[] | null> {
  const key = googleMapsKey();
  if (!key) return null;
  const center = near ?? LAGOS;
  const d = await call<{ suggestions?: { placePrediction?: { placeId: string; text?: { text: string } } }[] }>(
    'https://places.googleapis.com/v1/places:autocomplete',
    {
      what: 'autocomplete',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
      body: JSON.stringify({
        input,
        includedRegionCodes: ['ng'],
        locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: 30000 } },
        ...(near ? { origin: { latitude: near.lat, longitude: near.lng } } : {}),
        ...(sessionToken ? { sessionToken } : {}),
      }),
    },
  );
  if (!d) return null;
  return (d.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is { placeId: string; text: { text: string } } => !!p?.placeId && !!p.text?.text)
    .slice(0, 6)
    .map((p) => ({ placeId: p.placeId, address: p.text.text.replace(/, Nigeria$/, '') }));
}

/** The exact spot and full address of a picked suggestion (Place Details: location and address only). */
export async function googlePlace(placeId: string, sessionToken?: string): Promise<{ address: string; position: LatLng } | null> {
  const key = googleMapsKey();
  if (!key || !/^[\w-]{10,300}$/.test(placeId)) return null;
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
  const d = await call<{ formattedAddress?: string; location?: { latitude: number; longitude: number } }>(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}${qs}`,
    { what: 'place', headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'formattedAddress,location' } },
  );
  if (!d?.location || !d.formattedAddress) return null;
  return { address: d.formattedAddress.replace(/, Nigeria$/, ''), position: { lat: d.location.latitude, lng: d.location.longitude } };
}

type GeocodeResult = {
  formatted_address: string;
  geometry: { location: { lat: number; lng: number } };
  address_components?: { long_name: string; types: string[] }[];
};

/**
 * Drops what people don't write in an address: a Google plus code ("CXR3+52R"), the postcode and
 * ", Nigeria". "CXR3+52R, Akobo, Ibadan 200132, Oyo, Nigeria" → "Akobo, Ibadan, Oyo".
 */
export function tidyAddress(a: string): string {
  return a
    .replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\s*,?\s*/i, '')
    .replace(/\s+\d{6}\b/g, '')
    .replace(/,\s*Nigeria$/i, '')
    .replace(/\s*,\s*,/g, ',')
    .trim();
}

/** A place as a whole line plus the pieces a shop address form needs. */
export type PlaceParts = { address: string; street?: string; area?: string; city?: string; state?: string };

/** A typed Nigerian address → coordinates (Geocoding API). */
export async function googleGeocode(address: string): Promise<LatLng | null> {
  const key = googleMapsKey();
  if (!key) return null;
  const d = await call<{ status: string; results?: GeocodeResult[] }>(
    `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&components=country:NG&region=ng&key=${key}`,
    { what: 'geocode' },
  );
  const hit = d?.status === 'OK' ? d.results?.[0] : undefined;
  return hit ? { lat: hit.geometry.location.lat, lng: hit.geometry.location.lng } : null;
}

/** Coordinates → a street address (reverse geocoding), most specific result first. */
export async function googleReverse(pos: LatLng): Promise<PlaceParts | null> {
  const key = googleMapsKey();
  if (!key) return null;
  const d = await call<{ status: string; results?: GeocodeResult[] }>(
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${pos.lat},${pos.lng}&result_type=street_address|premise|route&key=${key}`,
    { what: 'reverse' },
  );
  const hit = d?.status === 'OK' ? d.results?.[0] : undefined;
  if (!hit) return null;
  const part = (...types: string[]) => hit.address_components?.find((c) => types.some((t) => c.types.includes(t)))?.long_name;
  const street = [part('street_number'), part('route')].filter(Boolean).join(' ') || part('premise');
  return {
    address: tidyAddress(hit.formatted_address),
    street: street || undefined,
    area: part('sublocality_level_1', 'sublocality', 'neighborhood'),
    city: part('locality', 'administrative_area_level_2'),
    state: part('administrative_area_level_1'),
  };
}

// Road distances between two spots rarely change: remember them (rounded to ~10 m) for a day.
const routeCache = new Map<string, { km: number; minutes: number; at: number }>();
const DAY_MS = 24 * 60 * 60 * 1000;
const spot = (p: LatLng) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

/**
 * Real riding distance and time between two spots (Routes API): two-wheeler routing where Google
 * offers it, otherwise driving.
 */
export async function googleRoute(from: LatLng, to: LatLng): Promise<{ km: number; minutes: number } | null> {
  const key = googleMapsKey();
  if (!key) return null;
  const k = `${spot(from)}>${spot(to)}`;
  const cached = routeCache.get(k);
  if (cached && Date.now() - cached.at < DAY_MS) return { km: cached.km, minutes: cached.minutes };
  const ask = (travelMode: 'TWO_WHEELER' | 'DRIVE') =>
    call<{ routes?: { distanceMeters?: number; duration?: string }[] }>('https://routes.googleapis.com/directions/v2:computeRoutes', {
      what: `route ${travelMode}`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration' },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
        destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
        travelMode,
      }),
    });
  let r = (await ask('TWO_WHEELER'))?.routes?.[0];
  if (!r?.distanceMeters) r = (await ask('DRIVE'))?.routes?.[0];
  if (!r?.distanceMeters) return null;
  const result = { km: r.distanceMeters / 1000, minutes: Math.max(1, Math.round(parseInt(r.duration ?? '0', 10) / 60)) };
  routeCache.set(k, { ...result, at: Date.now() });
  if (routeCache.size > 5000) routeCache.delete(routeCache.keys().next().value!);
  return result;
}
