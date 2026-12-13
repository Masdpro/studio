'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2 } from 'lucide-react';
import { CodeBoxes } from '@/components/auth/CodeBoxes';
import { useAuth } from '@/context/AuthContext';

const weak = (p: string) => /^(\d)\1{3}$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p);

/**
 * Create or change the account's 4-digit sign-in PIN. The website sends people here once after they sign in
 * if they have no PIN yet; next time, this browser signs in with the PIN and an emailed code.
 */
export default function PinPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState('/shop');
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get('next');
    if (n && n.startsWith('/') && !n.startsWith('//')) setNext(n);
  }, []);
  useEffect(() => {
    if (!loading && !user) router.replace('/auth/login?callbackUrl=%2Faccount%2Fpin');
  }, [loading, user, router]);

  const done = async (p: string) => {
    setError(null);
    if (!first) {
      if (weak(p)) {
        setError('That PIN is too easy to guess. Try another.');
        return setPin('');
      }
      setFirst(p);
      return setPin('');
    }
    if (p !== first) {
      setError('Those PINs didn’t match. Start again.');
      setFirst(null);
      return setPin('');
    }
    setBusy(true);
    try {
      const res = await fetch('/api/account/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: p }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? 'Could not save your PIN.');
      try { sessionStorage.setItem('cb-pin-ok', '1'); } catch { /* ignore */ }
      router.replace(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your PIN.');
      setFirst(null);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10"><KeyRound className="h-7 w-7 text-primary" /></span>
      <h1 className="mt-4 text-2xl font-bold">{first ? 'Confirm your PIN' : 'Create your sign-in PIN'}</h1>
      <p className="mb-8 mt-2 text-sm text-muted-foreground">
        {first ? 'Enter the same 4 digits again.' : 'Next time, sign in with this PIN and a code we email you. The same PIN works in the Closebuy app.'}
      </p>
      <CodeBoxes key={first ? 'confirm' : 'create'} length={4} secret value={pin} onChange={(v) => { setPin(v); setError(null); }} onDone={done} disabled={busy} invalid={!!error} />
      <p className="mt-4 min-h-5 text-sm text-destructive">{error}</p>
      {busy ? <Loader2 className="mt-2 h-5 w-5 animate-spin text-primary" /> : null}
    </div>
  );
}
