import { NextResponse } from 'next/server';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import { accountForSocial, SocialError, verifySocialToken } from '@/lib/social-auth';
import { mobileSession } from '../session/route';

/**
 * POST { provider: 'google' | 'apple', idToken, name? } — signs in (or signs up) from the app with Google or
 * Apple. Returns the same token and account details as the email sign-in, plus `created` for a new account.
 */
export async function POST(request: Request) {
  const limited = limitByIp(request, 'mobile-social', 30, 15 * 60 * 1000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const body = (await request.json().catch(() => ({}))) as { provider?: string; idToken?: string; name?: string };
  const provider = body.provider === 'google' || body.provider === 'apple' ? body.provider : null;
  if (!provider) return NextResponse.json({ error: 'Choose Google or Apple.' }, { status: 400 });
  try {
    const identity = await verifySocialToken(provider, String(body.idToken ?? ''), typeof body.name === 'string' ? body.name : null);
    const user = await accountForSocial(identity);
    return NextResponse.json({ ...(await mobileSession(user)), created: user.created });
  } catch (err) {
    if (err instanceof SocialError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
