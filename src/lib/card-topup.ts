'use client';

import { payInPopup } from '@/lib/paystack-popup';

export type CardTopUpResult = 'paid' | 'cancelled' | 'failed' | 'redirected';

/**
 * Adds `amount` to the wallet by card (Paystack's pop-up over the page) and waits until the server
 * has confirmed it, so the caller can carry on straight away (e.g. finish a booking). Paystack's
 * minimum top-up is ₦100. If the pop-up can't load, falls back to Paystack's own page.
 */
export async function topUpByCard(amount: number): Promise<CardTopUpResult> {
  const res = await fetch('/api/payments/wallet/initialize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: Math.max(100, Math.ceil(amount)) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error ?? 'Could not start the card payment.');
  const result = await payInPopup(data.accessCode);
  if (result === 'cancelled') return 'cancelled';
  if (result === 'unavailable') {
    window.location.href = data.authorizationUrl;
    return 'redirected';
  }
  // Paystack says paid: wait for our server to confirm and credit the wallet (usually a few seconds).
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, i < 5 ? 1000 : 2000));
    const v = await fetch(`/api/payments/wallet/verify?reference=${encodeURIComponent(data.reference)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (v?.success) {
      window.dispatchEvent(new Event('wallet:updated'));
      return 'paid';
    }
    if (v && !v.pending) return 'failed';
  }
  return 'failed';
}
