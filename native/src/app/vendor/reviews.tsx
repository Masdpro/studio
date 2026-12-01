import { Stack } from 'expo-router';
import { Card, ErrorNote, Loading, Row, Screen, Txt } from '@/components/ui';
import { ReviewList, ReviewScore, type ReviewItem, type ReviewSummary } from '@/components/Reviews';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';

/** The shop's score and what customers wrote, newest first. */
export default function ShopReviewsScreen() {
  const { user } = useSession();
  const q = useGet<{ summary: ReviewSummary; reviews: ReviewItem[] }>(['shop-reviews', user?.id, 'own'], user ? `/api/vendors/${user.id}/reviews?limit=50` : null);
  const s = q.data?.summary;
  return (
    <Screen side="shop" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Reviews' }} />
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading side="shop" /> : null}
      {s ? (
        <Card side="shop">
          {s.total ? (
            <>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt side="shop" weight="800" size={17}>Your score</Txt>
                <ReviewScore summary={s} size={15} />
              </Row>
              <Txt side="shop" muted size={13} style={{ marginTop: 4 }}>{s.positive} thumbs up and {s.total - s.positive} thumbs down. Shoppers see your score on your store page.</Txt>
            </>
          ) : (
            <Txt side="shop" muted>No reviews yet. Customers can review an order once they have received it.</Txt>
          )}
        </Card>
      ) : null}
      {q.data?.reviews.length ? (
        <Card side="shop" style={{ marginTop: 12 }}>
          <ReviewList reviews={q.data.reviews} empty="No comments yet, only thumbs." />
        </Card>
      ) : null}
    </Screen>
  );
}
