import { ROAD_FACTOR, deliveryFeeForKm, distanceKm, type LatLng } from '@/lib/delivery-fee';

/** Shops within this distance get a "Near you" badge on their products (straight line). */
export const NEAR_KM = 3;

type Pinned = { latitude?: number | null; longitude?: number | null };
const pinOf = (p: Pinned): LatLng | null => (p.latitude != null && p.longitude != null ? { lat: p.latitude, lng: p.longitude } : null);

/**
 * How far each shop is from the shopper, by its nearest pin (main shop or any branch). Shops that
 * haven't dropped a pin are left out, so they never show a made-up distance.
 */
export function shopDistances(
  from: LatLng,
  vendors: (Pinned & { id: string })[],
  branchesByVendor: Map<string, Pinned[]> = new Map(),
): Map<string, number> {
  const out = new Map<string, number>();
  for (const v of vendors) {
    const pins = [pinOf(v), ...(branchesByVendor.get(v.id) ?? []).map(pinOf)].filter((p): p is LatLng => !!p);
    if (!pins.length) continue;
    out.set(v.id, Math.min(...pins.map((p) => distanceKm(from, p))));
  }
  return out;
}

/** "450 m", "1.2 km", "18 km". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/** What delivery from a shop this far away would cost (same pricing the checkout uses). */
export const deliveryFeeFrom = (straightKm: number) => deliveryFeeForKm(straightKm * ROAD_FACTOR);

/** Beyond this, a delivery estimate isn't meaningful on a card: the shop is shown as further away. */
export const FAR_KM = 30;
