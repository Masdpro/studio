import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { useEffect } from 'react';
import { api } from './api';

const ADDRESS_KEY = 'closebuy-delivery-address';
const ASKED_KEY = 'closebuy-location-asked';

/** `source`: 'auto' from the phone's location, 'manual' when the customer typed or picked it. */
export type SavedAddress = { address: string; latitude?: number; longitude?: number; source: 'auto' | 'manual' };

export async function getSavedAddress(): Promise<SavedAddress | null> {
  try {
    const raw = await AsyncStorage.getItem(ADDRESS_KEY);
    const v = raw ? (JSON.parse(raw) as SavedAddress) : null;
    return v?.address?.trim() ? v : null;
  } catch {
    return null;
  }
}

const savedListeners = new Set<() => void>();
/** Runs `fn` whenever the delivery address changes; returns a function that stops it. */
export function onAddressSaved(fn: () => void): () => void {
  savedListeners.add(fn);
  return () => {
    savedListeners.delete(fn);
  };
}

export function saveAddress(a: SavedAddress) {
  return AsyncStorage.setItem(ADDRESS_KEY, JSON.stringify(a))
    .then(() => savedListeners.forEach((fn) => fn()))
    .catch(() => {});
}

let locatedThisLaunch = false;

/**
 * The phone's position: a fresh fix (up to 12 s), else the last one the phone knows.
 * Null when location is off or no fix is available.
 */
export async function currentPosition(): Promise<{ latitude: number; longitude: number } | null> {
  // Android: if the phone's Location is switched off, show the system "Turn on location" prompt first.
  if (Platform.OS === 'android' && !(await Location.hasServicesEnabledAsync().catch(() => true))) {
    await Location.enableNetworkProviderAsync().catch(() => {});
  }
  const fresh = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), 12_000)),
  ]);
  const pos = fresh ?? (await Location.getLastKnownPositionAsync().catch(() => null));
  return pos ? { latitude: pos.coords.latitude, longitude: pos.coords.longitude } : null;
}

/**
 * On landing, asks once to use the phone's location, then keeps the delivery address set to where the
 * customer is (refreshed once per app launch), unless they've chosen an address themselves. A chosen
 * address without map coordinates gets them looked up, so distances still work.
 */
export function useAutoLocation(enabled = true) {
  useEffect(() => {
    if (!enabled || locatedThisLaunch) return;
    locatedThisLaunch = true;
    (async () => {
      const saved = await getSavedAddress();
      if (saved?.source === 'manual') {
        if (saved.latitude != null && saved.longitude != null) return;
        const f = await api<{ latitude?: number; longitude?: number }>(`/api/geocode/forward?address=${encodeURIComponent(saved.address)}`).catch(() => null);
        if (f?.latitude != null && f.longitude != null) await saveAddress({ ...saved, latitude: f.latitude, longitude: f.longitude });
        return;
      }
      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        const asked = await AsyncStorage.getItem(ASKED_KEY).catch(() => null);
        if (asked || !perm.canAskAgain) return; // asked before and they said no: don't nag
        await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
        perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) return;
      }
      const pos = await currentPosition();
      if (!pos) {
        locatedThisLaunch = false; // location was off or slow: try again next time the home opens
        return;
      }
      const { latitude, longitude } = pos;
      const r = await api<{ address?: string }>(`/api/geocode/reverse?lat=${latitude}&lon=${longitude}`).catch(() => null);
      if ((await getSavedAddress())?.source === 'manual') return; // they chose one meanwhile
      // Keep the position even if the street name lookup failed: distances only need the coordinates.
      await saveAddress({ address: r?.address || saved?.address || 'Your location', latitude, longitude, source: 'auto' });
    })().catch(() => {
      locatedThisLaunch = false;
    });
  }, [enabled]);
}
