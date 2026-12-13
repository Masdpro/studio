'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

/**
 * Once per visit after signing in on the website: trusts this browser for PIN sign-in next time, and sends
 * anyone without a PIN to create one ("PIN across all").
 */
export function PinGate() {
  const { user } = useAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!user || path.startsWith('/account/pin') || path.startsWith('/auth')) return;
    const mark = `cb-pin-checked:${user.id}`;
    try {
      if (sessionStorage.getItem(mark)) return;
    } catch { /* storage blocked: check every page, harmless */ }
    fetch('/api/account/pin/status', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        try { sessionStorage.setItem(mark, '1'); } catch { /* ignore */ }
        if (!d.hasPin) router.push(`/account/pin?next=${encodeURIComponent(path)}`);
      })
      .catch(() => {});
  }, [user, path, router]);
  return null;
}
