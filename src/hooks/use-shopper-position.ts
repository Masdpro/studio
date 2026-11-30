'use client';

import { useEffect, useState } from 'react';
import type { LatLng } from '@/lib/delivery-fee';
import { getDeviceAddress, getSavedAddress } from '@/lib/delivery-address';

/**
 * Where the shopper is, for showing how far shops are: an address they chose themselves first,
 * else where their device said they were (asked once by the browser). Null until known.
 */
export function useShopperPosition(): LatLng | null {
  const [pos, setPos] = useState<LatLng | null>(null);
  useEffect(() => {
    const read = () => {
      const chosen = getSavedAddress();
      const a = chosen?.latitude != null && chosen.longitude != null ? chosen : getDeviceAddress();
      setPos(a?.latitude != null && a.longitude != null ? { lat: a.latitude, lng: a.longitude } : null);
    };
    read();
    window.addEventListener('device-address', read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener('device-address', read);
      window.removeEventListener('storage', read);
    };
  }, []);
  return pos;
}
