import * as Crypto from 'expo-crypto';
import { storage } from './storage';

const KEY = 'closebuy.deviceKey';
let cached: string | null = null;

/**
 * This phone's secret key (made once, kept in the phone's secure storage). The sign-in PIN only works
 * together with it, so a PIN is useless on any other phone.
 */
export async function deviceKey(): Promise<string> {
  if (cached) return cached;
  let k = await storage.get(KEY);
  if (!k) {
    const bytes = Crypto.getRandomBytes(32);
    k = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    await storage.set(KEY, k);
  }
  cached = k;
  return k;
}
