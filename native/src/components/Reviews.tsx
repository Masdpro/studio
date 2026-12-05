import { useQueryClient } from '@tanstack/react-query';
import { Bike, Store, ThumbsDown, ThumbsUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Divider, Field, Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { radius, type Side } from '@/lib/theme';

type Rating = 'positive' | 'negative';
export type ReviewSummary = { positive: number; total: number; percent: number | null };
type Given = { rating: Rating; comment: string | null } | null;
type OrderReviewData = { canReview: boolean; hasRider: boolean; vendor: Given; agent: Given };
export type ReviewItem = { id: string; rating: Rating; comment: string | null; createdAt: string; by: string };

/** "92% · 25 reviews" with a thumbs up; nothing until there is a first review. */
export function ReviewScore({ summary, side = 'shop', size = 13 }: { summary?: ReviewSummary | null; side?: Side; size?: number }) {
  const c = useColors(side);
  if (!summary?.total) return null;
  return (
    <Row gap={4}>
      <ThumbsUp color={c.success} size={size + 1} />
      <Txt side={side} size={size} weight="600">{summary.percent}%</Txt>
      <Txt side={side} size={size} muted>· {summary.total} review{summary.total === 1 ? '' : 's'}</Txt>
    </Row>
  );
}

function Thumbs({ value, onChange, side = 'shop' }: { value: Rating | null; onChange: (r: Rating) => void; side?: Side }) {
  const c = useColors(side);
  return (
    <Row gap={10}>
      {(['positive', 'negative'] as const).map((r) => {
        const on = value === r;
        const tone = r === 'positive' ? c.success : c.danger;
        const Icon = r === 'positive' ? ThumbsUp : ThumbsDown;
        return (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(r)}
            style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? tone : c.border, backgroundColor: c.card }}
          >
            <Icon color={on ? tone : c.muted} size={20} />
            <Txt side={side} weight="700" color={on ? tone : c.text}>{r === 'positive' ? 'Good' : 'Not good'}</Txt>
          </Pressable>
        );
      })}
    </Row>
  );
}

/** On a completed order: thumbs up/down and a comment for the shop and the rider, sent once. */
export function OrderReview({ orderId }: { orderId: string }) {
  const c = useColors('shop');
  const qc = useQueryClient();
  const q = useGet<OrderReviewData>(['order-review', orderId], `/api/orders/${orderId}/review`);
  const [shop, setShop] = useState<Rating | null>(null);
  const [shopNote, setShopNote] = useState('');
  const [rider, setRider] = useState<Rating | null>(null);
  const [riderNote, setRiderNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = q.data;
  if (!d?.canReview) return null;

  if (d.vendor) {
    const Icon = d.vendor.rating === 'positive' ? ThumbsUp : ThumbsDown;
    return (
      <Card side="shop" style={{ marginTop: 14 }}>
        <Row gap={8}>
          <Icon color={d.vendor.rating === 'positive' ? c.success : c.danger} size={18} />
          <Txt side="shop" weight="700">Thanks for your review</Txt>
        </Row>
        {d.vendor.comment ? <Txt side="shop" muted size={13} style={{ marginTop: 4 }}>“{d.vendor.comment}”</Txt> : null}
      </Card>
    );
  }

  const send = async () => {
    if (!shop) return setErr('Rate the shop with a thumbs up or down.');
    setErr(null);
    setBusy(true);
    try {
      const body = { vendor: { rating: shop, comment: shopNote }, ...(d.hasRider && rider ? { agent: { rating: rider, comment: riderNote } } : {}) };
      const saved = await api<OrderReviewData>(`/api/orders/${orderId}/review`, { body });
      qc.setQueryData(['order-review', orderId], saved);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card side="shop" style={{ marginTop: 14 }}>
      <Row gap={8} style={{ marginBottom: 10 }}><Store color={c.primary} size={18} /><Txt side="shop" weight="800">How was the shop?</Txt></Row>
      <Thumbs value={shop} onChange={setShop} />
      {shop ? <Field side="shop" value={shopNote} onChangeText={setShopNote} placeholder="What went well or could be better? (optional)" maxLength={500} multiline style={{ marginTop: 10, minHeight: 70 }} /> : <View style={{ height: 12 }} />}
      {d.hasRider ? (
        <>
          <Divider />
          <Row gap={8} style={{ marginVertical: 10 }}><Bike color={c.primary} size={18} /><Txt side="shop" weight="800">How was the rider?</Txt><Txt side="shop" muted size={12}>(optional)</Txt></Row>
          <Thumbs value={rider} onChange={setRider} />
          {rider ? <Field side="shop" value={riderNote} onChangeText={setRiderNote} placeholder="Anything to add about the delivery? (optional)" maxLength={500} multiline style={{ marginTop: 10, minHeight: 70 }} /> : <View style={{ height: 12 }} />}
        </>
      ) : null}
      {err ? <Txt side="shop" size={13} color={c.danger} style={{ marginBottom: 8 }}>{err}</Txt> : null}
      <Button side="shop" title="Send review" loading={busy} disabled={!shop} onPress={send} />
      <Txt side="shop" muted size={11} center style={{ marginTop: 8 }}>Reviews can’t be changed once sent. Shoppers see your first name with your comment.</Txt>
    </Card>
  );
}

type BookingReviewData = { canReview: boolean; review: Given };

/** On a finished booking: thumbs up/down and a comment for the professional, sent once. */
export function BookingReview({ bookingId, providerName }: { bookingId: string; providerName: string }) {
  const c = useColors('book');
  const qc = useQueryClient();
  const q = useGet<BookingReviewData>(['booking-review', bookingId], `/api/bookings/${bookingId}/review`);
  const [rating, setRating] = useState<Rating | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = q.data;
  if (!d?.canReview) return null;

  if (d.review) {
    const Icon = d.review.rating === 'positive' ? ThumbsUp : ThumbsDown;
    return (
      <Card side="book" style={{ marginTop: 16 }}>
        <Row gap={8}>
          <Icon color={d.review.rating === 'positive' ? c.success : c.danger} size={18} />
          <Txt side="book" weight="700">Thanks for your review</Txt>
        </Row>
        {d.review.comment ? <Txt side="book" muted size={13} style={{ marginTop: 4 }}>“{d.review.comment}”</Txt> : null}
      </Card>
    );
  }

  const send = async () => {
    if (!rating) return setErr('Choose a thumbs up or down.');
    setErr(null);
    setBusy(true);
    try {
      const saved = await api<BookingReviewData>(`/api/bookings/${bookingId}/review`, { body: { rating, comment: note } });
      qc.setQueryData(['booking-review', bookingId], saved);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card side="book" style={{ marginTop: 16 }}>
      <Txt side="book" weight="800" style={{ marginBottom: 10 }}>How was {providerName}?</Txt>
      <Thumbs side="book" value={rating} onChange={setRating} />
      {rating ? <Field side="book" value={note} onChangeText={setNote} placeholder="What went well or could be better? (optional)" maxLength={500} multiline style={{ marginTop: 10, minHeight: 70 }} /> : <View style={{ height: 12 }} />}
      {err ? <Txt side="book" size={13} color={c.danger} style={{ marginBottom: 8 }}>{err}</Txt> : null}
      <Button side="book" title="Send review" loading={busy} disabled={!rating} onPress={send} />
      <Txt side="book" muted size={11} center style={{ marginTop: 8 }}>Reviews can’t be changed once sent. Others see your first name with your comment.</Txt>
    </Card>
  );
}

/** The latest reviews with comments (a shop's page, or a shop or rider's own list). */
export function ReviewList({ reviews, side = 'shop', empty }: { reviews: ReviewItem[]; side?: Side; empty?: string }) {
  const c = useColors(side);
  const withWords = reviews.filter((r) => r.comment);
  if (!withWords.length) return empty ? <Txt side={side} muted size={13}>{empty}</Txt> : null;
  return (
    <View>
      {withWords.map((r, i) => (
        <View key={r.id}>
          {i ? <Divider /> : null}
          <View style={{ paddingVertical: 8 }}>
            <Row gap={6}>
              {r.rating === 'positive' ? <ThumbsUp color={c.success} size={14} /> : <ThumbsDown color={c.danger} size={14} />}
              <Txt side={side} weight="700" size={13}>{r.by}</Txt>
              <Txt side={side} muted size={12}>· {new Date(r.createdAt).toLocaleDateString()}</Txt>
            </Row>
            <Txt side={side} size={14} style={{ marginTop: 3 }}>{r.comment}</Txt>
          </View>
        </View>
      ))}
    </View>
  );
}
