import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, onApiSignedOut, setApiToken } from './api';
import { forgetThisPhone } from './push-token';
import { storage } from './storage';
import { knownAccounts, rememberAccount, setAccountPin, type KnownAccount } from './known-accounts';
import { AppState } from 'react-native';
import { deviceKey } from './device-key';
import type { Role, User } from './types';
import { queryClient } from './query';

type SessionState = {
  ready: boolean;
  user: User | null;
  signIn: (email: string, password: string) => Promise<User>;
  /** Google / Apple: signs in, or creates a customer account (`created`). */
  signInWithSocial: (provider: 'google' | 'apple', idToken: string, name?: string | null) => Promise<{ user: User; created: boolean }>;
  /** Finishes a browser sign-in (Google): swaps the code from cbuyapp.com plus the app's verifier for a token. */
  exchangeCode: (code: string, verifier: string) => Promise<{ user: User; created: boolean }>;
  /** Signs in with this phone's 4-digit PIN. */
  signInWithPin: (email: string, pin: string) => Promise<User>;
  /** True right after a full sign-in on a phone where the account has no PIN yet: offer to create one. */
  pinPrompt: boolean;
  clearPinPrompt: () => void;
  /** The app is locked: signed in, but the PIN (or fingerprint) is needed before it can be used. */
  locked: boolean;
  unlock: () => void;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  has: (role: Role) => boolean;
};

const Ctx = createContext<SessionState | null>(null);
const LOCK_AFTER_MS = 5 * 60 * 1000;

async function accountHasPinHere(email: string) {
  return !!(await knownAccounts()).find((a) => a.email === email.trim().toLowerCase())?.hasPin;
}
const TOKEN = 'closebuy.token';
const USER = 'closebuy.user';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [pinPrompt, setPinPrompt] = useState(false);
  const [locked, setLocked] = useState(false);

  const clear = useCallback(async () => {
    setApiToken(null);
    setUser(null);
    queryClient.clear();
    await Promise.all([storage.set(TOKEN, null), storage.set(USER, null)]);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { user: u } = await api<{ user: User }>('/api/mobile/session');
      setUser(u);
      await storage.set(USER, JSON.stringify(u));
    } catch (e: any) {
      if (e?.status === 401) await clear();
    }
  }, [clear]);

  useEffect(() => {
    onApiSignedOut(() => void clear());
    (async () => {
      const [t, u] = await Promise.all([storage.get(TOKEN), storage.get(USER)]);
      if (t) {
        setApiToken(t);
        try {
          if (u) {
            const parsed = JSON.parse(u) as User;
            setUser(parsed);
            // Every time the app opens: the PIN first (if the account has one on this phone).
            if (await accountHasPinHere(parsed.email)) setLocked(true);
          }
        } catch {
          /* ignore */
        }
        setReady(true);
        void refresh();
      } else setReady(true);
    })();
  }, [clear, refresh]);

  const keep = useCallback(async (res: { token: string; user: User }, method?: KnownAccount['method']) => {
    setApiToken(res.token);
    // Offered on the first screen next time (email, name and sign-in method only).
    await rememberAccount({ email: res.user.email, name: res.user.name, method }).catch(() => {});
    // A full sign-in (not the PIN): offer a PIN if this phone doesn't have one for the account yet.
    if (method) {
      api<{ hasPin: boolean }>(`/api/mobile/pin/status`, { body: { deviceKey: await deviceKey() } })
        .then(({ hasPin }) => { void setAccountPin(res.user.email, hasPin); setPinPrompt(!hasPin); })
        .catch(() => {});
    }
    await Promise.all([storage.set(TOKEN, res.token), storage.set(USER, JSON.stringify(res.user))]);
    queryClient.clear();
    setUser(res.user);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await api<{ token: string; user: User }>('/api/mobile/session', { body: { email: email.trim(), password } });
    await keep(res, 'password');
    return res.user;
  }, [keep]);

  const signInWithSocial = useCallback(async (provider: 'google' | 'apple', idToken: string, name?: string | null) => {
    const res = await api<{ token: string; user: User; created: boolean }>('/api/mobile/social', { body: { provider, idToken, name: name ?? undefined } });
    await keep(res, provider);
    return { user: res.user, created: res.created };
  }, [keep]);

  const exchangeCode = useCallback(async (code: string, verifier: string) => {
    const res = await api<{ token: string; user: User; created: boolean }>('/api/mobile/social/exchange', { body: { code, verifier } });
    await keep(res, 'google');
    return { user: res.user, created: res.created };
  }, [keep]);

  const signInWithPin = useCallback(async (email: string, pin: string) => {
    const res = await api<{ token: string; user: User }>('/api/mobile/pin/session', { body: { email: email.trim(), pin, deviceKey: await deviceKey() } });
    await keep(res);
    return res.user;
  }, [keep]);
  const clearPinPrompt = useCallback(() => setPinPrompt(false), []);
  const unlock = useCallback(() => setLocked(false), []);

  // Back from the background after 5 minutes or more: lock again.
  useEffect(() => {
    let away = 0;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = Date.now();
      else if (state === 'active' && away && Date.now() - away >= LOCK_AFTER_MS && user) {
        void accountHasPinHere(user.email).then((has) => { if (has) setLocked(true); });
      }
      if (state === 'active') away = 0;
    });
    return () => sub.remove();
  }, [user]);

  // Stop this phone's notifications for the account first, while still signed in.
  const signOut = useCallback(async () => {
    await forgetThisPhone();
    await clear();
  }, [clear]);

  const value = useMemo<SessionState>(
    () => ({ ready, user, signIn, signInWithSocial, exchangeCode, signInWithPin, pinPrompt, clearPinPrompt, locked, unlock, signOut, refresh, has: (r) => !!user?.roles?.includes(r) }),
    [ready, user, signIn, signInWithSocial, exchangeCode, signInWithPin, pinPrompt, clearPinPrompt, locked, unlock, signOut, refresh]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
