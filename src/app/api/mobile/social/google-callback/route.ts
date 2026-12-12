import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { accountForSocial, APP_REDIRECT, APP_STATE_COOKIE, CONFIRM_MAX_AGE_SECONDS, makeAppCode, makeConfirmCode, SocialError, verifySocialToken } from '@/lib/social-auth';

/**
 * Google posts the sign-in here (Sign in with Google, redirect mode) from cbuyapp.com/auth/app. We check
 * Google's anti-forgery token, sign in or create the account, and send the browser back to the app with a
 * short-lived code bound to the app's challenge (kept in a cookie by the /auth/app page).
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const jar = await cookies();
  const back = (q: Record<string, string>) => NextResponse.redirect(`${APP_REDIRECT}?${new URLSearchParams(q)}`, 303);
  // "<challenge>" to sign in, "<challenge>.confirm" to confirm it's you (before deleting the account).
  const [challenge = '', purpose] = (jar.get(APP_STATE_COOKIE)?.value ?? '').split('.');
  const csrfBody = String(form?.get('g_csrf_token') ?? '');
  const csrfCookie = jar.get('g_csrf_token')?.value ?? '';
  if (!form || !csrfBody || csrfBody !== csrfCookie) return back({ error: 'Sign-in could not be confirmed. Try again.' });
  try {
    if (purpose === 'confirm') {
      const identity = await verifySocialToken('google', String(form.get('credential') ?? ''), null, { maxAgeSeconds: CONFIRM_MAX_AGE_SECONDS });
      const res = back({ confirm: await makeConfirmCode(identity.email, challenge) });
      res.cookies.delete(APP_STATE_COOKIE);
      return res;
    }
    const identity = await verifySocialToken('google', String(form.get('credential') ?? ''));
    const user = await accountForSocial(identity);
    const code = await makeAppCode(user.id, challenge, user.created);
    const res = back({ code });
    res.cookies.delete(APP_STATE_COOKIE);
    return res;
  } catch (err) {
    return back({ error: err instanceof SocialError ? err.message : 'Could not sign in. Try again.' });
  }
}
