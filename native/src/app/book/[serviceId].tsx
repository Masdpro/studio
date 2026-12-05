import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Card, Chip, Divider, Empty, Field, Loading, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { day, duration } from '@/lib/format';
import { useCatalog, useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';
import { naira } from '@/lib/theme';
import { PaystackSheet, confirmPayment, type SheetResult } from '@/components/PaystackSheet';
import { rules } from '@/lib/field-rules';
import { useFieldChecks } from '@/lib/use-field-checks';

const BOOK_RULES = { address: rules.streetAddress, note: rules.maxLength(500, 'the note') };

type Slot = { startsAt: number; label: string };
type Every = 'none' | 'week' | '2weeks' | 'month';
const EVERY: { id: Every; label: string }[] = [
  { id: 'none', label: 'Just once' },
  { id: 'week', label: 'Every week' },
  { id: '2weeks', label: 'Every 2 weeks' },
  { id: 'month', label: 'Every month' },
];
const SESSIONS = [2, 3, 4, 6, 8, 10, 12];

export default function BookService() {
  const { serviceId, provider: slug, reschedule } = useLocalSearchParams<{ serviceId: string; provider?: string; reschedule?: string }>();
  const c = useColors('book');
  const qc = useQueryClient();
  const { user } = useSession();
  const { data } = useCatalog();
  const p = data?.providers.find((x) => x.slug === slug || x.services.some((s) => s.id === serviceId));
  const s = p?.services.find((x) => x.id === serviceId);
  const dates = useGet<{ dates: string[] }>(['dates', serviceId], `/api/services?serviceId=${serviceId}`);
  const [date, setDate] = useState<string>();
  const [slot, setSlot] = useState<Slot>();
  const [where, setWhere] = useState<'shop' | 'home'>('shop');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const checks = useFieldChecks<'address' | 'note'>(BOOK_RULES);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [every, setEvery] = useState<Every>('none');
  const [sessions, setSessions] = useState(4);
  // Paying the shortfall by card: Paystack in a sheet, then the booking goes through.
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [payRef, setPayRef] = useState<string | null>(null);
  const wallet = useGet<{ wallet: { balance: number } }>(['wallet'], user ? '/api/wallet' : null);
  const slots = useQuery({
    queryKey: ['slots', serviceId, date, reschedule],
    queryFn: () => api<{ slots: Slot[] }>(`/api/services/${serviceId}/slots?date=${date}${reschedule ? `&booking=${reschedule}` : ''}`),
    enabled: !!date,
  });

  useEffect(() => {
    if (!date && dates.data?.dates.length) setDate(dates.data.dates[0]);
  }, [dates.data, date]);
  useEffect(() => {
    if (s) setWhere(s.location === 'home' ? 'home' : 'shop');
  }, [s]);

  if (!s || !p) return <Screen side="book" edges={[]}>{data ? <Empty title="This service isn’t available" /> : <Loading side="book" />}</Screen>;

  const fee = where === 'home' ? s.callOutFee ?? 0 : 0;
  const total = s.price + fee;
  // With a deposit, 40% now and the rest from the wallet at the end of the job.
  const upfront = s.deposit ? Math.round(total * 40) / 100 : total;
  const balance = wallet.data?.wallet.balance;
  const shortBy = !reschedule && balance != null && balance < upfront ? Math.ceil(upfront - balance) : 0;

  const payShortfall = async () => {
    if (!checks.validateAll({ address: where === 'home' ? address : '12 Not needed', note })) return;
    setErr(null);
    setBusy(true);
    try {
      const { authorizationUrl, reference } = await api<{ authorizationUrl: string; reference: string }>('/api/payments/wallet/initialize', { body: { amount: Math.max(100, shortBy) } });
      setPayRef(reference);
      setPayUrl(authorizationUrl);
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  };
  const onPaid = async (r: SheetResult) => {
    setPayUrl(null);
    try {
      const res = await confirmPayment((ref) => api(`/api/payments/wallet/verify?reference=${encodeURIComponent(ref)}`), r.status === 'done' && r.reference ? r.reference : payRef!, r.status === 'done' ? 10 : 1);
      await qc.invalidateQueries({ queryKey: ['wallet'] });
      if (res.success) {
        await submit();
        return;
      }
      setErr(r.status === 'cancelled' ? 'Payment cancelled. You have not been charged.' : res.pending ? 'Payment not finished yet. If you paid, it will reach your wallet shortly; then book again.' : res.error ?? 'Payment was not completed.');
    } finally {
      setBusy(false);
      setPayRef(null);
    }
  };

  const submit = async () => {
    if (!checks.validateAll({ address: !reschedule && where === 'home' ? address : '12 Not needed', note })) return;
    if (!user) return router.push('/sign-in');
    setErr(null);
    setBusy(true);
    try {
      if (reschedule) {
        await api(`/api/bookings/${reschedule}`, { body: { action: 'reschedule', startsAt: slot!.startsAt } });
        qc.invalidateQueries({ queryKey: ['bookings'] });
        qc.invalidateQueries({ queryKey: ['booking', reschedule] });
        router.back();
        return;
      }
      const { booking } = await api<{ booking: { id: string } }>('/api/bookings', { body: { serviceId, startsAt: slot!.startsAt, location: where, address: where === 'home' ? address : undefined, note: note || undefined, repeat: every === 'none' ? undefined : { every, sessions } } });
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      qc.invalidateQueries({ queryKey: ['catalog'] });
      router.dismissTo('/activity');
      router.push(`/booking/${booking.id}`);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      side="book"
      edges={[]}
      footer={
        shortBy && slot ? (
          <Button side="book" title={`Pay ${naira(Math.max(100, shortBy))} by card and book`} loading={busy} disabled={where === 'home' && address.trim().length < 5} onPress={payShortfall} />
        ) : (
          <Button
            side="book"
            title={!slot ? 'Choose a time' : reschedule ? `Move to ${slot.label}` : `${p.instantBooking ? 'Book' : 'Request'} · pay ${naira(upfront)}`}
            disabled={!slot || (where === 'home' && address.trim().length < 5)}
            loading={busy}
            onPress={submit}
          />
        )
      }
    >
      <Stack.Screen options={{ title: reschedule ? 'Change time' : 'Book' }} />
      <PaystackSheet url={payUrl} onClose={onPaid} />
      <Txt side="book" size={20} weight="800">{s.name}</Txt>
      <Txt side="book" muted>{p.businessName} · {duration(s.durationMin)}</Txt>

      <Txt side="book" weight="700" style={{ marginTop: 20, marginBottom: 8 }}>Day</Txt>
      {dates.isLoading ? <Loading side="book" /> : null}
      {dates.data && !dates.data.dates.length ? <Txt side="book" muted>No days open for booking right now.</Txt> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {dates.data?.dates.map((d) => <Chip side="book" key={d} label={day(`${d}T12:00:00+01:00`)} active={date === d} onPress={() => { setDate(d); setSlot(undefined); }} />)}
      </ScrollView>

      <Txt side="book" weight="700" style={{ marginTop: 20, marginBottom: 8 }}>Time</Txt>
      {slots.isLoading ? <Loading side="book" /> : null}
      {slots.data && !slots.data.slots.length ? <Txt side="book" muted>Fully booked this day. Try another day.</Txt> : null}
      <Row style={{ flexWrap: 'wrap', rowGap: 8, marginBottom: 16 }}>
        {slots.data?.slots.map((x) => <Chip side="book" key={x.startsAt} label={x.label.replace(/^.*?,\s*/, '')} active={slot?.startsAt === x.startsAt} onPress={() => setSlot(x)} />)}
      </Row>

      {!reschedule && slot ? (
        <View>
          <Txt side="book" weight="700" style={{ marginTop: 4, marginBottom: 8 }}>Repeat</Txt>
          <Row style={{ flexWrap: 'wrap', rowGap: 8 }}>
            {EVERY.map((e) => <Chip side="book" key={e.id} label={e.label} active={every === e.id} onPress={() => setEvery(e.id)} />)}
          </Row>
          {every !== 'none' ? (
            <>
              <Txt side="book" muted size={13} style={{ marginTop: 12, marginBottom: 6 }}>Sessions in all</Txt>
              <Row style={{ flexWrap: 'wrap', rowGap: 8 }}>
                {SESSIONS.map((n) => <Chip side="book" key={n} label={String(n)} active={sessions === n} onPress={() => setSessions(n)} />)}
              </Row>
              <Txt side="book" muted size={12} style={{ marginTop: 8 }}>
                Same time, {every === 'week' ? 'every week' : every === '2weeks' ? 'every 2 weeks' : 'on the same date each month'}. All the dates are held for you now; each later session is paid from your wallet a day before. Cancel one session or the rest any time.
              </Txt>
            </>
          ) : null}
        </View>
      ) : null}

      {!reschedule && s.location === 'either' ? (
        <View>
          <Txt side="book" weight="700" style={{ marginTop: 20, marginBottom: 8 }}>Where</Txt>
          <Row>
            <Chip side="book" label="At their place" active={where === 'shop'} onPress={() => setWhere('shop')} />
            <Chip side="book" label={`Come to me${s.callOutFee ? ` (+${naira(s.callOutFee)})` : ''}`} active={where === 'home'} onPress={() => setWhere('home')} />
          </Row>
        </View>
      ) : null}
      {!reschedule && where === 'home' ? <Field side="book" label="Your address" {...checks.input('address', address, setAddress)} multiline style={{ minHeight: 60 }} /> : null}
      {!reschedule ? <Field side="book" label="Note for the business (optional)" {...checks.input('note', note, setNote)} multiline placeholder="Anything they should know" /> : null}

      {!reschedule ? (
        <Card side="book" style={{ marginTop: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}><Txt side="book" muted>Service</Txt><Txt side="book">{naira(s.price)}</Txt></Row>
          {fee ? <Row style={{ justifyContent: 'space-between', marginTop: 4 }}><Txt side="book" muted>Call-out fee</Txt><Txt side="book">{naira(fee)}</Txt></Row> : null}
          <Divider />
          <Row style={{ justifyContent: 'space-between' }}><Txt side="book" weight="800">Total</Txt><Txt side="book" weight="800">{naira(total)}</Txt></Row>
          {s.deposit ? (
            <>
              <Row style={{ justifyContent: 'space-between', marginTop: 4 }}><Txt side="book" muted>40% deposit now</Txt><Txt side="book" weight="700">{naira(upfront)}</Txt></Row>
              <Row style={{ justifyContent: 'space-between', marginTop: 4 }}><Txt side="book" muted>Rest, from your wallet at the end</Txt><Txt side="book">{naira(total - upfront)}</Txt></Row>
            </>
          ) : null}
          {every !== 'none' ? <Row style={{ justifyContent: 'space-between', marginTop: 4 }}><Txt side="book" muted>Each later session (a day before)</Txt><Txt side="book">{naira(upfront)}</Txt></Row> : null}
          {user ? <Txt side="book" size={13} muted style={{ marginTop: 6 }}>Wallet: {balance != null ? naira(balance) : '…'}</Txt> : null}
          <Txt side="book" size={12} muted style={{ marginTop: 6 }}>
            {p.instantBooking ? 'Confirmed straight away.' : 'Paid now and held until they accept. Full refund if they don’t.'} Free cancellation up to 24 hours before.
          </Txt>
        </Card>
      ) : null}
      {err ? <Txt side="book" color={c.danger} style={{ marginTop: 12 }}>{err}</Txt> : null}
    </Screen>
  );
}
