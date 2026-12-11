import { NextResponse } from 'next/server';
import { socialConfig } from '@/lib/social-auth';

export const dynamic = 'force-dynamic';

/** Which "Continue with Google / Apple" buttons to show, and their public client IDs. */
export async function GET() {
  return NextResponse.json(socialConfig(), { headers: { 'Cache-Control': 'public, max-age=300' } });
}
