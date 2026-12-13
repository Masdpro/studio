'use client';

import { SessionProvider, useSession, signIn as nextAuthSignIn, signOut as nextAuthSignOut } from 'next-auth/react';
import { useMemo, type ReactNode } from 'react';
import { rememberChoice } from '@/lib/keep-signed-in';

export type UserRole = 'customer' | 'vendor' | 'delivery_agent' | 'provider' | 'admin' | 'branch';

export function AuthProvider({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}

/**
 * Thin wrapper over NextAuth's useSession so the rest of the app has a
 * small, stable API (`user`, `loading`, `signIn`, `signUp`, `signOut`)
 * regardless of which auth library sits underneath.
 */
export function useAuth() {
  const { data: session, status, update } = useSession();
  const rolesKey = (session?.user?.roles ?? []).join(',');
  const accountRole = session?.user?.role;
  const roles = useMemo<UserRole[]>(() => (rolesKey ? (rolesKey.split(',') as UserRole[]) : accountRole ? [accountRole] : []), [rolesKey, accountRole]);

  /** `remember`: the person ticked "Keep me signed in" (30 days); otherwise until the browser closes. */
  const signIn = async (email: string, password: string, remember = false) => {
    // Set before signing in, so the very next page already sees the choice.
    rememberChoice(remember);
    const result = await nextAuthSignIn('credentials', { email, password, redirect: false });
    if (result?.error) {
      if (result.error.includes('EMAIL_NOT_VERIFIED')) throw new Error('EMAIL_NOT_VERIFIED');
      if (result.error.includes('TOO_MANY_ATTEMPTS')) throw new Error('TOO_MANY_ATTEMPTS');
      if (result.error.includes('ACCOUNT_SUSPENDED')) throw new Error('ACCOUNT_SUSPENDED');
      throw new Error('Invalid email or password');
    }
  };

  /** Website PIN sign-in, step 2: the attempt id and the emailed code (step 1 is /api/auth/pin-login). */
  const signInWithPinCode = async (challenge: string, code: string, remember = false) => {
    rememberChoice(remember);
    const result = await nextAuthSignIn('pin-code', { challenge, code, redirect: false });
    if (result?.error) throw new Error(result.error.startsWith('That') || result.error.startsWith('This') ? result.error : 'That code isn’t right or has expired. Check the latest email.');
  };

  /**
   * Creates the account but does NOT sign in: the user must confirm their email first.
   * For a vendor / agent sign-up with an email that already has an account (and its correct
   * password), the profile is added to that account instead (`addedToExisting`).
   * `extra` carries a phone number and (for vendors/agents) the business/agent profile.
   * Returns a dev-only `devCode` to show on screen, since no real emails are sent yet.
   */
  const signUp = async (
    email: string,
    password: string,
    role: UserRole,
    displayName?: string,
    extra?: { phone?: string; profile?: Record<string, unknown>; turnstileToken?: string | null },
  ): Promise<{ devCode?: string; emailVerified?: boolean; addedToExisting?: boolean }> => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, role, displayName, ...extra }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({ error: 'Registration failed' }));
      throw new Error(error ?? 'Registration failed');
    }
    const { devCode, emailVerified, addedToExisting } = await res.json().catch(() => ({}));
    return { devCode, emailVerified, addedToExisting };
  };

  const signOut = () => nextAuthSignOut({ redirect: false });

  return {
    user: session?.user ?? null,
    role: session?.user?.role ?? null,
    roles,
    isVendor: roles.includes('vendor'),
    isAgent: roles.includes('delivery_agent'),
    isProvider: roles.includes('provider'),
    refresh: () => update(),
    loading: status === 'loading',
    signIn,
    signInWithPinCode,
    signUp,
    signOut,
  };
}
