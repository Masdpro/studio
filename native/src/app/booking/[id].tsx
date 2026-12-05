import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { CalendarPlus, KeyRound, MapPin } from 'lucide-react-native';
import { googleCalendarLink } from '@/lib/booking-calendar';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { BookingReview } from '@/components/Reviews';
import { Button, Card, Empty, ErrorNote, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { confirmAsk } from '@/lib/confirm';
import { BOOKING_STATUS, when } from '@/lib/format';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { naira, radius } from '@/lib/theme';

type Booking = { id: string; serviceId: string; serviceName: string; providerName: string; providerSlug: string; providerAddress: string; startsAt: string; endsAt: string; location: 'shop' | 'home'; address: string | null; note: string | null; total: number; status: string; completionCode: string; canCancelFree: boolean; respondBy: string | null; cancelReason: string | null; paid: number; due: number; deposit: boolean; seriesId: string | null; payAt: number | null };

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors('book');
  const qc = useQueryClient();
  const q = useGet<{ bookings: Booking[] }>(['bookings'], '/api/bookings', { refetchInterval: 30000 });
  const b = q.data?.bookings.find((x) => x.id === id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!b) return <Screen side="book" edges={[]}>{q.isLoading ? <Loading side="book" /> : <Empty title="Booking not found" />}</Screen>;
  const s = BOOKING_STATUS[b.status] ?? { label: b.status, tone: 'neutral' as const };
  const active = b.status === 'Scheduled' || b.status === 'Requested' || b.status === 'Confirmed';

  const cancel = async (all = false) => {
    setErr(null);
    try {
      const { terms, series } = await api<{ terms: { late: boolean; refund: number; providerKeeps: number }; series: { sessions: number; refund: number } | null }>(`/api/bookings/${id}`);
      confirmAsk(
        all ? `Cancel ${series?.sessions ?? 1} sessions?` : 'Cancel this booking?',
        all
          ? `This session and every later one in this repeat booking.${series?.refund ? ` ${naira(series.refund)} comes back to your wallet.` : ''}`
          : terms.late ? `It’s less than 24 hours away: you get ${naira(terms.refund)} back and the business keeps ${naira(terms.providerKeeps)}.` : terms.refund ? `You get the full ${naira(terms.refund)} back in your wallet.` : 'Nothing has been paid for this session yet.',
        all ? 'Cancel all' : 'Cancel booking',
        async () => {
          setBusy(true);
          try {
            await api(`/api/bookings/${id}`, { body: { action: 'cancel', series: all } });
            qc.invalidateQueries({ queryKey: ['bookings'] });
            qc.invalidateQueries({ queryKey: ['wallet'] });
          } catch (e: any) {
            setErr(e.message);
          } finally {
            setBusy(false);
          }
        },
      );
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <Screen side="book" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Booking' }} />
      <Pill label={s.label} tone={s.tone} />
      <Txt side="book" size={22} weight="800" style={{ marginTop: 10 }}>{b.serviceName}</Txt>
      <Txt side="book" muted>{b.providerName}{b.seriesId ? ' · repeat booking' : ''}</Txt>
      <Txt side="book" size={17} weight="700" style={{ marginTop: 10 }}>{when(b.startsAt)}</Txt>

      {b.status === 'Confirmed' && b.completionCode ? (
        <View style={{ backgroundColor: c.primary, borderRadius: radius.lg, padding: 18, marginTop: 16 }}>
          <Row gap={8}><KeyRound color={c.onPrimary} size={18} /><Txt color={c.onPrimary} weight="700">Your code for the end of the job</Txt></Row>
          <Txt color={c.onPrimary} size={40} weight="800" style={{ letterSpacing: 10, marginVertical: 6 }} selectable>{b.completionCode}</Txt>
          <Txt color={c.onPrimary} size={13}>Give it to {b.providerName} only when the job is done and you’re happy. It releases the payment.</Txt>
        </View>
      ) : null}
      {b.status === 'Scheduled' && b.payAt ? (
        <Card side="book" style={{ marginTop: 16 }}>
          <Txt side="book">This time is held for you. {naira(b.deposit ? Math.round(b.total * 40) / 100 : b.total)} is taken from your wallet on {when(new Date(b.payAt).toISOString())}. If your wallet is short then, top up before 12 hours to go or the time is released.</Txt>
        </Card>
      ) : null}
      {b.status === 'Confirmed' && b.due > 0 ? <Card side="book" style={{ marginTop: 16 }}><Txt side="book">{naira(b.paid)} deposit paid. The other {naira(b.due)} is taken from your wallet when you give your code at the end, so keep it there.</Txt></Card> : null}
      {b.status === 'Requested' ? <Card side="book" style={{ marginTop: 16 }}><Txt side="book">Waiting for {b.providerName} to accept.{b.respondBy ? ` If they don’t reply by ${when(b.respondBy)}, you get a full refund.` : ''}</Txt></Card> : null}

      <Card side="book" style={{ marginTop: 16 }}>
        <Row gap={8} style={{ alignItems: 'flex-start' }}>
          <MapPin size={16} color={c.muted} />
          <Txt side="book" size={14} style={{ flex: 1 }}>{b.location === 'home' ? `They come to you: ${b.address}` : b.providerAddress}</Txt>
        </Row>
        {b.note ? <Txt side="book" size={14} muted style={{ marginTop: 8 }}>Your note: {b.note}</Txt> : null}
        <Row style={{ justifyContent: 'space-between', marginTop: 10 }}><Txt side="book" muted>Paid</Txt><Txt side="book" weight="700">{naira(b.total)}</Txt></Row>
        {b.cancelReason ? <Txt side="book" size={13} muted style={{ marginTop: 8 }}>Reason: {b.cancelReason}</Txt> : null}
      </Card>
      {b.status === 'Completed' ? <BookingReview bookingId={b.id} providerName={b.providerName} /> : null}
      <ErrorNote error={err ? new Error(err) : null} />
      <Button side="book" kind="secondary" title={`Message ${b.providerName}`} style={{ marginTop: 16 }} onPress={() => router.push(`/messages/new?booking=${b.id}`)} />
      {b.status === 'Confirmed' ? (
        <Button
          side="book"
          kind="ghost"
          title="Add to calendar"
          icon={<CalendarPlus size={16} color={c.text} />}
          style={{ marginTop: 8 }}
          onPress={() => Linking.openURL(googleCalendarLink({ id: b.id, serviceName: b.serviceName, with: b.providerName, startsAt: +new Date(b.startsAt), endsAt: +new Date(b.endsAt), where: b.location === 'home' ? b.address ?? '' : b.providerAddress }))}
        />
      ) : null}
      {active ? (
        <View style={{ gap: 10, marginTop: 16 }}>
          {b.status === 'Confirmed' || b.status === 'Scheduled' ? <Button side="book" kind="secondary" title="Change time" onPress={() => router.push(`/book/${b.serviceId}?provider=${b.providerSlug}&reschedule=${b.id}`)} /> : null}
          <Button side="book" kind="ghost" title={b.seriesId ? 'Cancel this session' : 'Cancel booking'} loading={busy} onPress={() => cancel(false)} />
          {b.seriesId ? <Button side="book" kind="ghost" title="Cancel this and later sessions" disabled={busy} onPress={() => cancel(true)} /> : null}
        </View>
      ) : (
        <Button side="book" kind="secondary" title="Book again" style={{ marginTop: 16 }} onPress={() => router.push(`/provider/${b.providerSlug}`)} />
      )}
    </Screen>
  );
}
