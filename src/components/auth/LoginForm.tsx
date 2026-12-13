'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { rules } from '@/lib/field-rules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/context/AuthContext';
import { postLoginDestination } from '@/lib/post-login';
import { SocialButtons } from '@/components/auth/SocialButtons';
import { CodeBoxes } from '@/components/auth/CodeBoxes';

type Found = { exists: boolean; hasPassword?: boolean; hasPin?: boolean; pinHere?: boolean };
type Step = 'email' | 'password' | 'pin' | 'code' | 'google' | 'none';

/**
 * Website sign-in, email first:
 * - first time in this browser: the password (or Google / Apple);
 * - after that: the 4-digit PIN, then a 6-digit code emailed to the account.
 * Accounts without a PIN are asked to create one right after signing in (see PinGate).
 */
export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, signInWithPinCode } = useAuth();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);
  const verified = searchParams.get('verified');
  const reset = searchParams.get('reset');
  const changed = searchParams.get('changed');

  const go = async () => {
    const callbackUrl = searchParams.get('callbackUrl');
    const safe = callbackUrl && callbackUrl.startsWith('/') && !callbackUrl.startsWith('//');
    router.push(safe ? callbackUrl : await postLoginDestination());
    router.refresh();
  };
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');

  const lookUp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const bad = rules.email(email);
    if (bad) return setError(bad);
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
      const d = (await res.json()) as Found & { error?: string };
      if (!res.ok) throw new Error(d.error ?? 'Something went wrong. Please try again.');
      setFound(d);
      setStep(!d.exists ? 'none' : d.pinHere ? 'pin' : d.hasPassword ? 'password' : 'google');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const withPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return setError('Enter your password.');
    setError(null);
    setUnverified(false);
    setBusy(true);
    try {
      // Never kept: every visit signs in again (the session ends when the browser closes).
      await signIn(email, password, false);
      await go();
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      if (m === 'ACCOUNT_SUSPENDED') setError('This account has been suspended. Please contact Closebuy support.');
      else if (m === 'TOO_MANY_ATTEMPTS') setError('Too many wrong attempts. Please wait 15 minutes, or reset your password.');
      else if (m === 'EMAIL_NOT_VERIFIED') {
        setUnverified(true);
        setError('Please confirm your email address before signing in.');
      } else setError('That password isn’t right.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async (p: string) => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/pin-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), pin: p }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPin('');
        // The PIN no longer works in this browser: back to the password.
        if (d.code === 'NO_PIN' || d.code === 'PIN_LOCKED') setStep(found?.hasPassword ? 'password' : 'google');
        throw new Error(d.error ?? 'Could not sign in. Try again.');
      }
      setChallenge(d.challenge);
      setDevCode(d.devCode ?? null);
      setCode('');
      setStep('code');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const withCode = async (c: string) => {
    if (!challenge) return;
    setError(null);
    setBusy(true);
    try {
      await signInWithPinCode(challenge, c, false);
      await go();
    } catch (err) {
      setCode('');
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    setStep('email');
    setPassword('');
    setPin('');
    setCode('');
    setError(null);
  };


  const titles: Record<Step, [string, string?]> = {
    email: ['Sign in', 'Enter the email you use for Closebuy.'],
    password: ['Enter your password'],
    pin: ['Enter your PIN', 'Then we’ll email you a code to finish.'],
    code: ['Check your email', `We sent a 6-digit code to ${email.trim().toLowerCase()}.`],
    google: ['Continue with Google', 'This account was created with Google, so it signs in with Google.'],
    none: ['No account yet', 'No Closebuy account uses this email.'],
  };
  const [title, sub] = titles[step];

  return (
    <div className="mx-auto w-full max-w-[400px] space-y-6">
        {step !== 'email' ? (
          <button type="button" onClick={back} className="mx-auto flex items-center gap-2 rounded-full border border-[#ebe8e3] bg-white py-1.5 pl-1.5 pr-4 text-sm font-medium text-foreground hover:bg-[#f4f2ee]">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ff8f66] text-xs font-bold text-white">{email.trim()[0]?.toUpperCase()}</span>
            {email.trim().toLowerCase()}
            <ArrowLeft className="h-3.5 w-3.5 rotate-180 text-muted-foreground" />
          </button>
        ) : null}
        <div className={step === 'pin' || step === 'code' ? 'text-center' : ''}>
          <h1 className="text-[30px] font-extrabold leading-tight tracking-tight text-[#16120f]">{title}</h1>
          {sub ? <p className="mt-2 text-[15px] text-muted-foreground">{sub}</p> : null}
        </div>

        {verified === '1' && <Alert><AlertDescription>Email confirmed. You can sign in now.</AlertDescription></Alert>}
        {(reset === '1' || changed === '1') && <Alert><AlertDescription>Password updated. Sign in with your new password.</AlertDescription></Alert>}
        {verified === '0' && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>That confirmation link is invalid or has expired. Sign in to get a new code.</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {error}{' '}
              {unverified ? <Link href={`/auth/check-email?email=${encodeURIComponent(email)}`} className="font-medium underline">Enter my code</Link> : null}
            </AlertDescription>
          </Alert>
        )}

        {step === 'email' && (
          <>
            <form onSubmit={lookUp} className="space-y-3">
              <Input type="email" autoComplete="email" autoFocus placeholder="Email address" className="h-14 rounded-2xl border-transparent bg-[#f4f2ee] px-5 text-base focus-visible:border-[#ff8f66] focus-visible:ring-[#ff8f66]/20" value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }} />
              <Button type="submit" className="h-14 w-full rounded-full bg-[#16120f] text-base font-bold text-white hover:bg-[#16120f]/90" disabled={busy || !email.trim()}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Continue
              </Button>
            </form>
            <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
            <SocialButtons onDone={go} />
          </>
        )}

        {step === 'password' && (
          <form onSubmit={withPassword} className="space-y-3">
            <Input type="password" autoComplete="current-password" autoFocus placeholder="Password" className="h-14 rounded-2xl border-transparent bg-[#f4f2ee] px-5 text-base focus-visible:border-[#ff8f66] focus-visible:ring-[#ff8f66]/20" value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }} />
            <div className="text-right"><Link href="/auth/forgot-password" className="text-sm font-semibold text-[#f2683c]">Forgot password?</Link></div>
            <Button type="submit" className="h-14 w-full rounded-full bg-[#16120f] text-base font-bold text-white hover:bg-[#16120f]/90" disabled={busy || !password}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Sign in
            </Button>
          </form>
        )}

        {step === 'pin' && (
          <div className="space-y-4">
            <CodeBoxes length={4} secret value={pin} onChange={(v) => { setPin(v); setError(null); }} onDone={sendCode} disabled={busy} invalid={!!error} />
            {busy ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" /> : null}
            <div className="flex justify-between text-sm">
              {found?.hasPassword ? <button type="button" className="font-medium text-muted-foreground hover:text-foreground" onClick={() => { setStep('password'); setError(null); }}>Use password instead</button> : <span />}
              <Link href="/auth/forgot-password" className="font-semibold text-[#f2683c]">Forgot PIN?</Link>
            </div>
          </div>
        )}

        {step === 'code' && (
          <div className="space-y-4">
            <CodeBoxes length={6} value={code} onChange={(v) => { setCode(v); setError(null); }} onDone={withCode} disabled={busy} invalid={!!error} />
            {busy ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" /> : null}
            {devCode ? <p className="text-center text-xs text-muted-foreground">Test code: {devCode}</p> : null}
            <p className="text-center text-sm text-muted-foreground">
              Didn&apos;t get it?{' '}
              <button type="button" className="font-semibold text-[#f2683c]" onClick={() => { setStep('pin'); setPin(''); setError(null); }}>Send a new code</button>
            </p>
          </div>
        )}

        {step === 'google' && <SocialButtons onDone={go} />}

        {step === 'none' && (
          <Button asChild className="h-14 w-full rounded-full bg-[#16120f] text-base font-bold text-white hover:bg-[#16120f]/90"><Link href="/auth/register/customer">Create an account</Link></Button>
        )}
      <p className="pt-4 text-center text-sm text-muted-foreground">
        New to Closebuy? <Link href="/auth/register/customer" className="font-semibold text-foreground underline-offset-4 hover:underline">Create an account</Link>
      </p>
      {process.env.NODE_ENV !== 'production' && (
        <p className="text-center text-xs text-muted-foreground">Demo logins (password: password123): customer@closebuy.ng, vendor@closebuy.ng, agent@closebuy.ng, admin@closebuy.ng</p>
      )}
    </div>
  );
}
