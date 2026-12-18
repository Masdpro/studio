import { NextResponse } from 'next/server';
import { providerOr401 } from '@/lib/booking-api';
import { getProvider } from '@/lib/services/providers';
import { SERVICE_CATEGORIES } from '@/lib/service-categories';
import { SERVICE_CATALOG } from '@/lib/service-catalog';

/** Quick add: common services in every category (the provider's own first), grouped by trade, with typical prices and times. */
export async function GET() {
  const v = await providerOr401();
  if ('res' in v) return v.res;
  const mine = getProvider(v.id)?.category ?? null;
  const categories = SERVICE_CATEGORIES.map((c) => ({ id: c.id, label: c.label, groups: SERVICE_CATALOG[c.id] }));
  categories.sort((a, b) => Number(b.id === mine) - Number(a.id === mine));
  return NextResponse.json({ category: mine, categories });
}
