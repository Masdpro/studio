import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { userHasRole } from '@/lib/roles';
import { recentReviews, reviewSummary } from '@/lib/services/reviews';

/** GET — the signed-in rider's score and latest reviews from customers. */
export async function GET() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id || !userHasRole(id, 'delivery_agent')) return NextResponse.json({ error: 'Delivery agent sign-in required.' }, { status: 401 });
  return NextResponse.json({ summary: reviewSummary('delivery_agent', id), reviews: recentReviews('delivery_agent', id, 20) });
}
