'use client';

import { useEffect, useRef } from 'react';

/** Fired on window when something the signed-in person can see has changed (see LiveUpdates). */
export const LIVE_EVENT = 'closebuy:changed';

/**
 * Runs `reload(true)` whenever something that concerns the signed-in person changes, so the page shows it
 * without a refresh: an approval, a new order, a status change, a payment. `true` means "quietly": keep
 * what's on screen while the new data loads (no spinner).
 */
export function useLiveRefresh(reload: (quiet: true) => unknown, enabled = true) {
  const ref = useRef(reload);
  ref.current = reload;
  useEffect(() => {
    if (!enabled) return;
    const on = () => void ref.current(true);
    window.addEventListener(LIVE_EVENT, on);
    return () => window.removeEventListener(LIVE_EVENT, on);
  }, [enabled]);
}
