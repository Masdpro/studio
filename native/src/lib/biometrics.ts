import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { storage } from './storage';

/**
 * Fingerprint / Face ID sign-in: the PIN is kept in the phone's secure storage and only released after the
 * phone's own fingerprint or face check, then used for the normal PIN sign-in.
 */
const keyFor = (email: string) => `closebuy.bio.${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

export async function biometricInfo(): Promise<{ available: boolean; label: string }> {
  if (Platform.OS === 'web') return { available: false, label: '' };
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const label = face ? (Platform.OS === 'ios' ? 'Face ID' : 'face unlock') : Platform.OS === 'ios' ? 'Touch ID' : 'fingerprint';
    return { available: hardware && enrolled, label };
  } catch {
    return { available: false, label: '' };
  }
}

export async function enableBiometrics(email: string, pin: string) {
  await storage.set(keyFor(email), pin);
}

export async function disableBiometrics(email: string) {
  await storage.set(keyFor(email), null);
}

export async function biometricsOn(email: string): Promise<boolean> {
  return !!(await storage.get(keyFor(email)).catch(() => null));
}

/** Asks for the fingerprint/face; resolves with the saved PIN, or null if cancelled or failed. */
export async function pinFromBiometrics(email: string): Promise<string | null> {
  const pin = await storage.get(keyFor(email)).catch(() => null);
  if (!pin) return null;
  const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Sign in to Closebuy', cancelLabel: 'Use PIN', disableDeviceFallback: true });
  return res.success ? pin : null;
}
