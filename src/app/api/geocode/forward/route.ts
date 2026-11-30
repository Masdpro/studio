import { NextResponse } from 'next/server';
import { geocodeAddress } from '@/lib/services/geocode';

/**
 * Turns a free-text address into coordinates: Google when GOOGLE_MAPS_API_KEY is set, otherwise
 * OpenStreetMap's free Nominatim (proxied, so we can send the User-Agent its usage policy requires).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get('address')?.trim().slice(0, 300);
  if (!address) return NextResponse.json({ error: 'address query param is required.' }, { status: 400 });
  const pos = await geocodeAddress(address);
  if (!pos) return NextResponse.json({ error: 'No match found for that address.' }, { status: 404 });
  return NextResponse.json({ latitude: pos.lat, longitude: pos.lng });
}
