import { NextResponse } from 'next/server';
import { googlePlace } from '@/lib/google-maps';

/** Where a picked Google address suggestion is: its full address and exact spot. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') ?? '';
  const session = (searchParams.get('session') ?? '').replace(/[^\w-]/g, '').slice(0, 64) || undefined;
  const place = await googlePlace(id, session);
  if (!place) return NextResponse.json({ error: 'Could not find that address.' }, { status: 404 });
  return NextResponse.json({ address: place.address, latitude: place.position.lat, longitude: place.position.lng });
}
