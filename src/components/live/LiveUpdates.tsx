'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { LIVE_EVENT } from '@/hooks/use-live-refresh';

const EVERY_MS = 3000;

/**
 * Keeps every page up to date while it's open. Every few seconds (while the tab is visible) it asks the
 * server for a short fingerprint of everything that concerns this person (GET /api/pulse). When it
 * changes, pages that listen (useLiveRefresh) reload their data quietly, the wallet and notification bell
 * update, and server-rendered parts refresh. Coming back to the tab checks straight away.
 */
export function LiveUpdates() {
  const { user } = useAuth();
  const router = useRouter();
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let last: string | null = null;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const r = await fetch('/api/pulse', { cache: 'no-store' });
        const { stamp } = (await r.json()) as { stamp: string | null };
        if (stamp && last && stamp !== last) {
          window.dispatchEvent(new Event(LIVE_EVENT));
          window.dispatchEvent(new Event('wallet:updated'));
          window.dispatchEvent(new Event('notifications:updated'));
          window.dispatchEvent(new Event('messages:updated'));
          router.refresh();
        }
        if (stamp) last = stamp;
      } catch {
        // Offline: try again on the next tick.
      } finally {
        busy = false;
      }
    };
    void check();
    const t = window.setInterval(check, EVERY_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [userId, router]);
  return null;
}
