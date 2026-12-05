import { NextResponse } from 'next/server';
import { providerEarnings } from '@/lib/services/providers';
import { providerOr401 } from '@/lib/booking-api';

export const dynamic = 'force-dynamic';

/** The signed-in professional's earnings: ?days=7|30|90 (default 30). */
export async function GET(request: Request) {
  const v = await providerOr401();
  if ('res' in v) return v.res;
  const d = Number(new URL(request.url).searchParams.get('days'));
  return NextResponse.json({ earnings: providerEarnings(v.id, [7, 30, 90].includes(d) ? d : 30) });
}
