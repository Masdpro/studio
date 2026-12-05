import { NextResponse } from 'next/server';
import { recentReviews, reviewSummary } from '@/lib/services/reviews';

/** GET — a professional's score (thumbs up out of all reviews) and latest reviews. Public, like their page. */
export async function GET(request: Request, { params }: { params: Promise<{ providerId: string }> }) {
  const { providerId } = await params;
  const limit = Number(new URL(request.url).searchParams.get('limit')) || 20;
  return NextResponse.json({ summary: reviewSummary('provider', providerId), reviews: recentReviews('provider', providerId, limit) });
}
