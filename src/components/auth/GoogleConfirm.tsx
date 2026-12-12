'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

/**
 * "Confirm with Google": a fresh Google sign-in whose ID token proves it's the account owner (used before
 * deleting an account that signs in with Google and has no password). Calls onToken with the token.
 */
export function GoogleConfirm({ onToken }: { onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cb = useRef(onToken);
  cb.current = onToken;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cfg = await fetch('/api/auth/social-config').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!cfg?.google) return setErr('Google confirmation isn’t available right now.');
      const w = window as unknown as { google?: { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } } };
      if (!w.google) {
        await new Promise<void>((resolve) => {
          const s = document.createElement('script');
          s.src = 'https://accounts.google.com/gsi/client';
          s.async = true;
          s.onload = () => resolve();
          s.onerror = () => resolve();
          document.head.appendChild(s);
        });
      }
      if (cancelled || !w.google || !box.current) return setErr(w.google ? null : 'Google could not load. Check your connection.');
      w.google.accounts.id.initialize({
        client_id: cfg.google,
        ux_mode: 'popup',
        callback: (res: { credential: string }) => { setDone(true); cb.current(res.credential); },
      });
      w.google.accounts.id.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 300 });
    })();
    return () => { cancelled = true; };
  }, []);

  if (err) return <p className="text-sm text-destructive">{err}</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">You sign in with Google, so confirm it’s you with the Google account you use for Closebuy.</p>
      {done ? <p className="flex items-center gap-2 text-sm font-medium text-green-700"><CheckCircle2 className="h-4 w-4" /> Confirmed with Google</p> : null}
      <div ref={box} className={done ? 'hidden' : 'flex min-h-[44px]'} />
    </div>
  );
}
