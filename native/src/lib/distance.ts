import { useEffect, useMemo, useState } from 'react';
import { getSavedAddress, onAddressSaved } from './my-location';
import { useCatalog } from './query';

export type LatLng = { lat: number; lng: number };

/** Shops within this distance count as "local" (straight line). */
export const NEAR_KM = 3;
/** Beyond this a delivery estimate isn't meaningful on a card: the shop is shown as further away. */
export const FAR_KM = 30;

/** Straight-line distance in km. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Same pricing as the server: ₦1,000 for the first 2 km of road, +₦100/km, in ₦50 steps, at most ₦2,500. */
export function deliveryFeeFrom(straightKm: number): number {
  const road = straightKm * 1.4;
  return Math.min(2500, Math.ceil((1000 + 100 * Math.max(0, road - 2)) / 50) * 50);
}

/** "450 m", "1.2 km", "18 km". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/** Where the shopper is (their delivery address, set from the phone's location or chosen by them). */
export function useShopperPosition(): LatLng | null {
  const [pos, setPos] = useState<LatLng | null>(null);
  useEffect(() => {
    const read = () =>
      getSavedAddress().then((a) => setPos(a?.latitude != null && a.longitude != null ? { lat: a.latitude, lng: a.longitude } : null));
    read();
    return onAddressSaved(read);
  }, []);
  return pos;
}

/** How far each professional is (roughly, from their rounded location), by id. */
export function useProviderDistances(): Map<string, number> {
  const pos = useShopperPosition();
  const { data } = useCatalog();
  return useMemo(() => {
    const out = new Map<string, number>();
    if (!pos || !data) return out;
    for (const p of data.providers ?? []) if (p.near) out.set(p.id, distanceKm(pos, p.near));
    return out;
  }, [pos, data]);
}

/** How far each shop is from the shopper, by its nearest pin (main shop or a branch). Shops without a pin are left out. */
export function useShopDistances(): Map<string, number> {
  const pos = useShopperPosition();
  const { data } = useCatalog();
  return useMemo(() => {
    const out = new Map<string, number>();
    if (!pos || !data) return out;
    const pins = new Map<string, LatLng[]>();
    const add = (id: string, lat?: number | null, lng?: number | null) => {
      if (lat == null || lng == null) return;
      pins.set(id, [...(pins.get(id) ?? []), { lat, lng }]);
    };
    for (const v of data.vendors) add(v.id, v.latitude, v.longitude);
    for (const b of data.branches ?? []) add(b.vendorId, b.latitude, b.longitude);
    for (const [id, list] of pins) out.set(id, Math.min(...list.map((p) => distanceKm(pos, p))));
    return out;
  }, [pos, data]);
}
