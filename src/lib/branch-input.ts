import { parsePin } from '@/lib/shop-pin';
import { geocodeAddress } from '@/lib/services/geocode';
import type { VendorBranch } from '@/lib/types';

const STATUSES = ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] as const;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Validates a branch payload. Returns the cleaned fields or an error message. */
export function parseBranchInput(body: any, partial = false): { data: Partial<Omit<VendorBranch, 'id' | 'vendorId'>> } | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Invalid request.' };
  const data: Partial<Omit<VendorBranch, 'id' | 'vendorId'>> = {};
  for (const [key, max] of [['name', 80], ['streetAddress', 200], ['city', 80], ['country', 80]] as const) {
    if (body[key] !== undefined || !partial) {
      const v = str(body[key], max);
      if (!v) return { error: `${key === 'streetAddress' ? 'Street address' : key[0].toUpperCase() + key.slice(1)} is required.` };
      data[key] = v;
    }
  }
  for (const [key, max] of [['locationTag', 80], ['marketId', 64], ['phone', 30], ['operatingHours', 120]] as const) {
    if (body[key] !== undefined) data[key] = str(body[key], max) || undefined;
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return { error: 'Invalid status.' };
    data.status = body.status;
  }
  if (body.imageUrl !== undefined) {
    const u = str(body.imageUrl, 200);
    if (u && !/^\/api\/uploads\/[0-9a-f-]{36}\.(jpg|png|gif|webp)$/.test(u)) return { error: 'Invalid image.' };
    data.imageUrl = u;
  }
  const pin = parsePin(body.latitude, body.longitude);
  if ('error' in pin) return { error: pin.error };
  if (pin.pin) {
    data.latitude = pin.pin.latitude ?? undefined;
    data.longitude = pin.pin.longitude ?? undefined;
  }
  return { data };
}

/** Best-effort address → coordinates (Google when configured, else OpenStreetMap); never throws. */
export async function geocode(address: string): Promise<{ latitude: number; longitude: number } | null> {
  const pos = await geocodeAddress(address).catch(() => null);
  return pos ? { latitude: pos.lat, longitude: pos.lng } : null;
}
