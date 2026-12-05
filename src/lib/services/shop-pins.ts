import { and, eq, isNotNull, isNull, ne, or } from 'drizzle-orm';
import { db } from '@/db';
import { serviceProviders, vendorBranches, vendors } from '@/db/schema';
import { log } from '@/lib/log';
import { geocodeAddress } from '@/lib/services/geocode';
import { inNigeria } from '@/lib/shop-pin';

/**
 * Shops get a map pin from their street address automatically, so they show up by distance even
 * if the owner never drops one. The owner can still move it; a pin they set is never overwritten.
 */

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** "29 Lawani Street, Yaba, Nigeria" → a pin in Nigeria, or null if the address can't be placed. */
export async function pinFromAddress(street?: string | null, city?: string | null, country?: string | null) {
  if (!street?.trim()) return null;
  // Tests never reach a real map service (the pin tests switch this on with a fake one).
  if (process.env.NODE_ENV === 'test' && !process.env.PIN_FROM_ADDRESS_IN_TESTS) return null;
  const address = [street, city, country || 'Nigeria'].map((s) => s?.trim()).filter(Boolean).join(', ');
  const pos = await geocodeAddress(address).catch(() => null);
  if (!pos || !inNigeria(pos.lat, pos.lng)) return null;
  return { latitude: round(pos.lat), longitude: round(pos.lng) };
}

/** Pins the shop from its address if it has none yet. Never throws. */
export async function autoPinVendor(vendorId: string): Promise<boolean> {
  try {
    const v = db.select().from(vendors).where(eq(vendors.id, vendorId)).get();
    if (!v || (v.latitude != null && v.longitude != null)) return false;
    const pin = await pinFromAddress(v.streetAddress, v.city, v.country);
    if (!pin) return false;
    // Only if still unpinned (the owner may have dropped one meanwhile).
    db.update(vendors).set(pin).where(and(eq(vendors.id, vendorId), or(isNull(vendors.latitude), isNull(vendors.longitude)))).run();
    return true;
  } catch (err) {
    log.warn('Could not pin shop from its address', { area: 'maps', vendorId, err });
    return false;
  }
}

/** Pins a professional's business from its address if it has no pin yet. Never throws. */
export async function autoPinProvider(providerId: string): Promise<boolean> {
  try {
    const p = db.select().from(serviceProviders).where(eq(serviceProviders.id, providerId)).get();
    if (!p || (p.latitude != null && p.longitude != null)) return false;
    const pin = await pinFromAddress([p.streetAddress, p.area].filter(Boolean).join(', '), p.city, p.country);
    if (!pin) return false;
    db.update(serviceProviders).set(pin).where(and(eq(serviceProviders.id, providerId), or(isNull(serviceProviders.latitude), isNull(serviceProviders.longitude)))).run();
    return true;
  } catch (err) {
    log.warn('Could not pin a professional from their address', { area: 'maps', providerId, err });
    return false;
  }
}

/** Gives every unpinned shop and branch a pin from its address. Slow on purpose (free map lookups are rate-limited). */
export async function backfillShopPins(pause = 1100): Promise<{ shops: number; branches: number }> {
  const wait = () => new Promise((r) => setTimeout(r, pause));
  let shops = 0, branches = 0;
  const unpinned = (lat: any, lng: any, street: any) => and(or(isNull(lat), isNull(lng)), isNotNull(street), ne(street, ''));
  for (const v of db.select({ id: vendors.id }).from(vendors).where(unpinned(vendors.latitude, vendors.longitude, vendors.streetAddress)).all()) {
    if (await autoPinVendor(v.id)) shops++;
    await wait();
  }
  for (const b of db.select().from(vendorBranches).where(unpinned(vendorBranches.latitude, vendorBranches.longitude, vendorBranches.streetAddress)).all()) {
    const pin = await pinFromAddress(b.streetAddress, b.city, b.country);
    if (pin) {
      db.update(vendorBranches).set(pin).where(and(eq(vendorBranches.id, b.id), or(isNull(vendorBranches.latitude), isNull(vendorBranches.longitude)))).run();
      branches++;
    }
    await wait();
  }
  let pros = 0;
  for (const p of db.select({ id: serviceProviders.id }).from(serviceProviders).where(unpinned(serviceProviders.latitude, serviceProviders.longitude, serviceProviders.streetAddress)).all()) {
    if (await autoPinProvider(p.id)) pros++;
    await wait();
  }
  if (shops || branches || pros) log.info('Pinned shops and professionals from their addresses', { area: 'maps', shops, branches, professionals: pros });
  return { shops, branches };
}

let started = false;
/** Once, shortly after the server starts. */
export function startShopPinBackfill() {
  if (started || process.env.NODE_ENV === 'test') return;
  started = true;
  const t = setTimeout(() => void backfillShopPins().catch((err) => log.error('Shop pin backfill failed', { area: 'maps', err })), 20_000);
  t.unref?.();
}
