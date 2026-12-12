'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * "Continue with Google" for the phone app. The app opens this page in the phone's browser with a
 * challenge; Google posts the sign-in to /api/mobile/social/google-callback, which sends the browser back
 * to the app with a short-lived code.
 */
export default function AppSignInPage() {
  return (
    <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-primary" />}>
      <AppSignIn />
    </Suspense>
  );
}

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } };
  }
}

function AppSignIn() {
  const params = useSearchParams();
  const challenge = params.get('challenge') ?? '';
  // purpose=confirm: the app asks the person to confirm it's them (before deleting the account).
  const confirm = params.get('purpose') === 'confirm';
  const box = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) return setErr('This sign-in link is not valid. Go back to the Closebuy app and try again.');
    // Google posts back cross-site, so this cookie must be SameSite=None.
    document.cookie = `cb-app-signin=${challenge}${confirm ? '.confirm' : ''}; Path=/api/mobile/social; Max-Age=600; Secure; SameSite=None`;
    (async () => {
      const cfg = await fetch('/api/auth/social-config').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!cfg?.google) return setErr('Google sign-in isn’t available right now.');
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('load'));
        document.head.appendChild(s);
      }).catch(() => setErr('Google sign-in could not load. Check your connection.'));
      if (!window.google || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: cfg.google,
        ux_mode: 'redirect',
        login_uri: `${window.location.origin}/api/mobile/social/google-callback`,
      });
      window.google.accounts.id.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 320 });
    })();
  }, [challenge, confirm]);

  return (
    <Card className="w-full max-w-sm text-center">
      <CardHeader>
        <CardTitle>{confirm ? 'Confirm it’s you' : 'Continue to Closebuy'}</CardTitle>
        <CardDescription>{confirm ? 'Choose the Google account you use for Closebuy. You’ll go straight back to the app.' : 'Choose your Google account. You’ll go straight back to the app.'}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {err ? <p className="text-sm text-destructive">{err}</p> : <div ref={box} className="flex min-h-[44px] justify-center" />}
        <a href="closebuy://auth?error=cancelled" className="block text-sm text-muted-foreground underline">Back to the app</a>
      </CardContent>
    </Card>
  );
}
