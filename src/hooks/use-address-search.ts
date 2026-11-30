'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AddressSuggestion } from '@/lib/address-search';

const newSession = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

/**
 * Address suggestions for what the customer is typing (debounced; needs 3+ characters).
 * `resolve` fills in the exact spot of a picked suggestion when it came without one (Google), and
 * starts a new search session: Google bills the typing and the pick together.
 */
export function useAddressSearch(query: string, near?: { latitude?: number; longitude?: number } | null) {
  const [results, setResults] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const session = useRef(newSession());
  const q = query.trim();
  useEffect(() => {
    if (q.length < 3) { setResults([]); setLoading(false); return; }
    let off = false;
    setLoading(true);
    const t = setTimeout(() => {
      const bias = near?.latitude != null && near?.longitude != null ? `&lat=${near.latitude}&lon=${near.longitude}` : '';
      fetch(`/api/geocode/search?q=${encodeURIComponent(q)}${bias}&session=${session.current}`)
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions: AddressSuggestion[] }) => { if (!off) setResults(d.suggestions ?? []); })
        .catch(() => { if (!off) setResults([]); })
        .finally(() => { if (!off) setLoading(false); });
    }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [q, near?.latitude, near?.longitude]);

  const resolve = useCallback(async (s: AddressSuggestion): Promise<AddressSuggestion> => {
    const token = session.current;
    session.current = newSession();
    if (s.latitude != null && s.longitude != null) return s;
    if (!s.placeId) return s;
    try {
      const r = await fetch(`/api/geocode/place?id=${encodeURIComponent(s.placeId)}&session=${token}`);
      if (!r.ok) return s;
      const d = (await r.json()) as { address: string; latitude: number; longitude: number };
      return { address: d.address || s.address, latitude: d.latitude, longitude: d.longitude };
    } catch {
      return s;
    }
  }, []);

  return { results, loading, resolve };
}
