import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { API_URL } from './api';

/**
 * "Continue with Google" without a Google SDK in the app: the phone's browser opens cbuyapp.com/auth/app,
 * Google signs the person in there, and the browser comes back to closebuy://auth?code=…. The code only
 * works together with the secret verifier this app made, so a code caught by another app is useless.
 *
 * The code can reach the app two ways: as the result of the browser session, or (if Android hands it over
 * as a fresh link) through the /auth screen. Both call finishGoogle(); only the first one counts.
 */
let pending: { verifier: string; finishing: Promise<{ created: boolean }> | null } | null = null;

/** Reads ?code= / ?error= from a closebuy://auth link (no URL class: React Native's is incomplete). */
export function readAuthLink(url: string): { code?: string; confirm?: string; error?: string } {
  const query = url.split('?')[1] ?? '';
  const out: Record<string, string> = {};
  for (const part of query.split('&')) {
    const [k, v = ''] = part.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return { code: out.code, confirm: out.confirm, error: out.error };
}

async function makeChallenge() {
  const verifier = b64url(Crypto.getRandomBytes(32));
  const challenge = b64(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  return { verifier, challenge };
}

/**
 * "Confirm with Google" (before deleting an account that has no password): a fresh Google sign-in in the
 * browser that signs nobody in, only proves which Google account it was. Resolves with a short-lived code
 * plus its verifier for the delete request, or null if closed; throws Google's error text.
 */
export async function confirmGoogle(): Promise<{ confirmCode: string; verifier: string } | null> {
  const { verifier, challenge } = await makeChallenge();
  // Android may hand the code over as a fresh link to /auth instead; that screen calls takeConfirm().
  const viaLink = new Promise<string>((resolve) => { pendingConfirm = resolve; });
  try {
    const res = await WebBrowser.openAuthSessionAsync(`${API_URL}/auth/app?challenge=${challenge}&purpose=confirm`, 'closebuy://auth');
    const { confirm, error } = res.type === 'success' ? readAuthLink(res.url) : {};
    if (confirm) return { confirmCode: confirm, verifier };
    if (error && error !== 'cancelled') throw new Error(error);
    const late = await Promise.race([viaLink, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    return late ? { confirmCode: late, verifier } : null;
  } finally {
    pendingConfirm = null;
  }
}

let pendingConfirm: ((code: string) => void) | null = null;

/** Hands a confirmation code that arrived as a link to the waiting confirmGoogle(). */
export function takeConfirm(code: string) {
  pendingConfirm?.(code);
}

/** Opens the browser sign-in. Resolves with the code (or null if closed / cancelled); throws Google's error text. */
export async function startGoogle(): Promise<{ code: string; verifier: string } | null> {
  const { verifier, challenge } = await makeChallenge();
  pending = { verifier, finishing: null };
  const res = await WebBrowser.openAuthSessionAsync(`${API_URL}/auth/app?challenge=${challenge}`, 'closebuy://auth');
  if (res.type !== 'success') return null;
  const { code, error } = readAuthLink(res.url);
  if (!code) {
    if (error && error !== 'cancelled') throw new Error(error);
    return null;
  }
  return { code, verifier };
}

/** Swaps a code for the sign-in once, however many times it arrives. */
export function finishGoogle(code: string, exchange: (code: string, verifier: string) => Promise<{ created: boolean }>): Promise<{ created: boolean }> | null {
  if (!pending) return null;
  if (!pending.finishing) {
    const p = pending;
    p.finishing = exchange(code, p.verifier).finally(() => {
      if (pending === p) pending = null;
    });
  }
  return pending?.finishing ?? null;
}

const b64 = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function b64url(bytes: Uint8Array): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += abc[(n >> 18) & 63] + abc[(n >> 12) & 63] + (i + 1 < bytes.length ? abc[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? abc[n & 63] : '');
  }
  return out;
}
