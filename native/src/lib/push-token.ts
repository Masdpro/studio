import { Platform } from 'react-native';
import { api } from './api';
import { storage } from './storage';

/** This phone's Expo push token, remembered so sign-out can remove it from the account. */
const PUSH_TOKEN = 'closebuy.pushToken';

export async function rememberThisPhone(token: string): Promise<void> {
  await api('/api/mobile/push-token', { body: { token, platform: Platform.OS } });
  await storage.set(PUSH_TOKEN, token);
}

/** Removes this phone from the signed-in account, so its notifications stop. Call before signing out. */
export async function forgetThisPhone(): Promise<void> {
  try {
    const token = await storage.get(PUSH_TOKEN);
    if (!token) return;
    await storage.set(PUSH_TOKEN, null);
    await api('/api/mobile/push-token', { method: 'DELETE', body: { token } });
  } catch {
    /* offline or already signed out: the server moves the phone to whoever signs in on it next */
  }
}
