import { NextResponse } from 'next/server';
import { recentReviews, reviewSummary } from '@/lib/services/reviews';

/** GET — a shop's score (thumbs up out of all reviews) and its latest reviews. Public, like the store page. */
export async function GET(request: Request, { params }: { params: Promise<{ vendorId: string }> }) {
  const { vendorId } = await params;
  const limit = Number(new URL(request.url).searchParams.get('limit')) || 20;
  return NextResponse.json({ summary: reviewSummary('vendor', vendorId), reviews: recentReviews('vendor', vendorId, limit) });
}
