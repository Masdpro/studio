import { focusManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { api } from './api';
import { queryClient } from './query';
import { useSession } from './session';

/**
 * Keeps what's on screen up to date while the app is open, so an approval, a new order or a status change
 * shows up without leaving the screen. The server gives a short fingerprint of everything that concerns
 * this person (GET /api/pulse); we check it every few seconds and, when it changes, reload the data the
 * open screens use. Coming back to the app also reloads anything out of date.
 */
const EVERY_MS = 3000;
let last: string | null = null;
let checking = false;

/** Reloads every list and screen currently showing (the shop catalogue keeps its own pace). */
export function refreshEverything() {
  void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'catalog' });
}

async function check() {
  if (checking) return;
  checking = true;
  try {
    const { stamp } = await api<{ stamp: string | null }>('/api/pulse');
    if (stamp && last && stamp !== last) refreshEverything();
    last = stamp;
  } catch {
    // Offline: try again on the next tick.
  } finally {
    checking = false;
  }
}

/** Ask the server now (after doing something, or when the app comes back to the front). */
export const checkForChanges = () => void check();

// React Query refetches out-of-date data when the app comes back to the front.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
}

export function LiveUpdates() {
  const { user } = useSession();
  const userId = user?.id ?? null;
  useEffect(() => {
    last = null;
    if (!userId) return;
    let active = AppState.currentState === 'active' || Platform.OS === 'web';
    void check();
    const timer = setInterval(() => {
      if (active) void check();
    }, EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      active = s === 'active';
      if (active) void check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [userId]);
  return null;
}
