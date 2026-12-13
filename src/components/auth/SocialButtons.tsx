'use client';

import { useEffect, useRef, useState } from 'react';
import { signIn } from 'next-auth/react';
import { Loader2 } from 'lucide-react';
import { rememberChoice } from '@/lib/keep-signed-in';

type Config = { google: string | null; apple: { webClientId: string | null } | null };

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } };
    AppleID?: { auth: { init: (o: object) => void; signIn: () => Promise<{ authorization: { id_token: string }; user?: { name?: { firstName?: string; lastName?: string } } }> } };
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('load'));
    document.head.appendChild(s);
  });
}

/**
 * "Continue with Google" and "Continue with Apple": one tap signs in, or creates a customer account for a
 * new email. Each button shows only once it is set up on the server. `onDone` runs after signing in.
 */
export function SocialButtons({ onDone, label = 'continue' }: { onDone: () => void | Promise<void>; label?: 'continue' | 'signup' }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const googleBox = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    fetch('/api/auth/social-config').then((r) => (r.ok ? r.json() : null)).then(setConfig).catch(() => setConfig(null));
  }, []);

  const finish = async (provider: 'google' | 'apple', idToken: string, name?: string) => {
    setBusy(true);
    setErr(null);
    rememberChoice(false); // never kept: the session ends when the browser closes (sign in on every visit)
    const r = await signIn('social', { provider, idToken, name: name ?? '', redirect: false });
    if (r?.error) {
      setBusy(false);
      setErr(r.error === 'CredentialsSignin' ? 'Could not sign in. Try again.' : r.error);
      return;
    }
    await done.current();
  };

  useEffect(() => {
    const clientId = config?.google;
    if (!clientId || !googleBox.current) return;
    let cancelled = false;
    loadScript('https://accounts.google.com/gsi/client')
      .then(() => {
        if (cancelled || !window.google || !googleBox.current) return;
        window.google.accounts.id.initialize({ client_id: clientId, callback: (res: { credential: string }) => finish('google', res.credential), ux_mode: 'popup' });
        window.google.accounts.id.renderButton(googleBox.current, {
          type: 'standard', theme: 'outline', size: 'large', shape: 'pill', logo_alignment: 'center',
          text: label === 'signup' ? 'signup_with' : 'continue_with',
          width: Math.min(googleBox.current.offsetWidth || 360, 400),
        });
      })
      .catch(() => setErr('Google sign-in could not load. Check your connection.'));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config?.google, label]);

  const apple = async () => {
    const clientId = config?.apple?.webClientId;
    if (!clientId) return;
    setErr(null);
    try {
      await loadScript('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js');
      window.AppleID!.auth.init({ clientId, scope: 'name email', redirectURI: `${window.location.origin}/auth/login`, usePopup: true });
      const res = await window.AppleID!.auth.signIn();
      const n = res.user?.name;
      await finish('apple', res.authorization.id_token, [n?.firstName, n?.lastName].filter(Boolean).join(' '));
    } catch (e) {
      // Closing the Apple window is not an error worth showing.
      if (!(e && typeof e === 'object' && 'error' in e && (e as { error: string }).error === 'popup_closed_by_user')) setErr('Apple sign-in did not finish. Try again.');
    }
  };

  if (!config || (!config.google && !config.apple?.webClientId)) return null;
  return (
    <div className="space-y-3">
      {config.google ? <div ref={googleBox} className="flex min-h-[44px] w-full justify-center" /> : null}
      {config.apple?.webClientId ? (
        <button type="button" onClick={apple} disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-black text-sm font-semibold text-white hover:bg-black/85 disabled:opacity-60">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16.37 12.6c-.02-2.2 1.8-3.27 1.88-3.32-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.65.8-3.33.8-.7 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.1 8.79.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.52-.71 2.85-.71s1.7.71 2.87.69c1.19-.02 1.94-1.08 2.66-2.15.84-1.23 1.19-2.43 1.2-2.49-.03-.01-2.3-.88-2.3-3.51zM14.2 6.13c.6-.74 1.01-1.75.9-2.77-.87.04-1.94.6-2.56 1.32-.56.64-1.05 1.68-.92 2.68.97.07 1.97-.5 2.58-1.23z" /></svg>
          {label === 'signup' ? 'Sign up with Apple' : 'Continue with Apple'}
        </button>
      ) : null}
      {busy ? <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Signing you in…</p> : null}
      {err ? <p className="text-center text-sm text-destructive">{err}</p> : null}
      <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or use your email <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
