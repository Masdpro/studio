'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

/** How many message threads have something unread (checked every minute, and when 'messages:updated' fires). */
export function useUnreadMessages(): number {
  const { user } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user) return setN(0);
    let live = true;
    const load = () =>
      fetch('/api/messages', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => live && d && setN(d.unread ?? 0))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    window.addEventListener('messages:updated', load);
    return () => {
      live = false;
      clearInterval(t);
      window.removeEventListener('messages:updated', load);
    };
  }, [user]);
  return n;
}
