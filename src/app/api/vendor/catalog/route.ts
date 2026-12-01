import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { userHasRole } from '@/lib/roles';
import { BUSINESS_TYPES } from '@/lib/product-catalog';

/**
 * GET -> { types } — the ready-made product lists for Quick add (business type → group → products,
 * with the catalog photo where there is one). The phone app uses it; the website has the list built in.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id || !userHasRole(id, 'vendor')) return NextResponse.json({ error: 'Vendor sign-in required.' }, { status: 401 });
  const types = BUSINESS_TYPES.map((t) => ({
    id: t.id,
    label: t.label,
    blurb: t.blurb,
    groups: t.groups.map((g) => ({ id: g.id, label: g.label, items: g.items.map(({ name, description, image }) => ({ name, description, image })) })),
  }));
  return NextResponse.json({ types }, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}
