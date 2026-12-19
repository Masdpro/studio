import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { pulseFor } from '@/lib/services/pulse';

export const dynamic = 'force-dynamic';

/**
 * GET → { stamp }: changes whenever something the signed-in person can see changes (see pulseFor). The
 * website and the app poll it every few seconds and reload what's on screen when it moves.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ stamp: null }, { headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ stamp: pulseFor(session.user.id) }, { headers: { 'Cache-Control': 'no-store' } });
}
