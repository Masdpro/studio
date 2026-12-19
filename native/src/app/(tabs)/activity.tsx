import { router } from 'expo-router';
import { Bike, CalendarCheck, ChevronRight, PackageCheck, Receipt, ShoppingBag, Store, Truck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ErrandRequestSheet } from '@/components/ErrandRequest';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Button, Card, Empty, ErrorNote, H1, Img, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { BOOKING_STATUS, ERRAND_STATUS, orderStatus, when } from '@/lib/format';
import { useCatalog, useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { naira, radius } from '@/lib/theme';
import type { Errand, Order } from '@/lib/types';

/** The errands shortcut: a rider buys and brings anything, from any shop or market. */
function ErrandsBanner({ onPress }: { onPress: () => void }) {
  const { c } = useSide();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Errands: ask a rider to buy for you"
      onPress={onPress}
      style={({ pressed }) => ({ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: 'rgba(255,143,102,0.35)', opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Bike size={22} color={c.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt weight="700">Need something bought?</Txt>
        <Txt size={13} muted>Send a rider on an errand to any shop or market</Txt>
      </View>
      <ChevronRight color={c.text} size={18} />
    </Pressable>
  );
}

function OrderRow({ o, shop }: { o: Order; shop?: string }) {
  const { c } = useSide();
  const s = orderStatus(o.status);
  const first = o.items[0];
  const more = o.items.length - 1;
  const count = o.items.reduce((n, i) => n + i.quantity, 0);
  const delivery = o.deliveryPreference === 'delivery';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Order ${first?.name ?? ''}, ${s.label}`}
      onPress={() => router.push(`/order/${o.id}`)}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: c.dark ? c.card : '#ffffff', borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.88 : 1 })}
    >
      {first?.imageUrl ? (
        <Img uri={first.imageUrl} style={{ width: 64, height: 64 }} radius={radius.md} />
      ) : (
        <View style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
          <ShoppingBag size={24} color={c.muted} />
        </View>
      )}
      <View style={{ flex: 1, gap: 3 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          {shop ? (
            <Row gap={4} style={{ flex: 1 }}>
              <Store size={12} color={c.muted} />
              <Txt size={12} weight="600" muted numberOfLines={1} style={{ flex: 1 }}>{shop}</Txt>
            </Row>
          ) : <View style={{ flex: 1 }} />}
          <Pill label={s.label} tone={s.tone} />
        </Row>
        <Txt weight="700" numberOfLines={1}>
          {first ? `${first.name}${more > 0 ? ` + ${more} more` : ''}` : 'Order'}
        </Txt>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={4} style={{ flex: 1 }}>
            {delivery ? <Truck size={13} color={c.muted} /> : <PackageCheck size={13} color={c.muted} />}
            <Txt size={12} muted numberOfLines={1} style={{ flex: 1 }}>
              {delivery ? 'Delivery' : 'Pickup'} · {count} item{count === 1 ? '' : 's'} · {when(o.createdAt)}
            </Txt>
          </Row>
          <Txt size={15} weight="800">{naira(o.totalAmount)}</Txt>
        </Row>
      </View>
    </Pressable>
  );
}

function ErrandRow({ e }: { e: Errand }) {
  const { c } = useSide();
  const s = ERRAND_STATUS[e.status] ?? { label: e.status, tone: 'neutral' as const };
  const total = e.finalTotalCost ?? (e.estimatedTotalItemCost != null ? e.estimatedTotalItemCost + (e.deliveryFee ?? 0) : null);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Errand: ${e.itemsDescription}, ${s.label}`}
      onPress={() => router.push(`/errands/${e.id}`)}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: c.dark ? c.card : '#ffffff', borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.88 : 1 })}
    >
      <View style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Bike size={26} color={c.primary} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          {/* The Errand tag tells it apart from shop orders. */}
          <View style={{ backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Txt size={11} weight="800" color={c.onPrimary}>ERRAND</Txt>
          </View>
          <Pill label={s.label} tone={s.tone} />
        </Row>
        <Txt weight="700" numberOfLines={1}>{e.itemsDescription}</Txt>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={4} style={{ flex: 1 }}>
            <Store size={13} color={c.muted} />
            <Txt size={12} muted numberOfLines={1} style={{ flex: 1 }}>{e.preferredStore || 'Any shop'} · {when(e.createdAt)}</Txt>
          </Row>
          {total != null ? <Txt size={15} weight="800">{naira(total)}</Txt> : <Txt size={12} muted>Awaiting quotes</Txt>}
        </Row>
      </View>
    </Pressable>
  );
}

type Show = 'all' | 'orders' | 'errands';

function Orders() {
  const { c } = useSide();
  const q = useGet<{ orders: Order[] }>(['orders'], '/api/orders');
  const er = useGet<{ errands: Errand[] }>(['errands'], '/api/errands');
  const { data: catalog } = useCatalog();
  const [asking, setAsking] = useState(false);
  const [show, setShow] = useState<Show>('all');
  const shopName = new Map((catalog?.vendors ?? []).map((v) => [v.id, v.businessName]));
  // Shop orders and errands in one list, newest first; errands carry an Errand tag.
  const rows = [
    ...(show !== 'errands' ? (q.data?.orders ?? []).map((o) => ({ kind: 'order' as const, at: +new Date(o.createdAt), o })) : []),
    ...(show !== 'orders' ? (er.data?.errands ?? []).map((e) => ({ kind: 'errand' as const, at: +new Date(e.createdAt), e })) : []),
  ].sort((a, b) => b.at - a.at);
  const loading = q.isLoading || er.isLoading;
  const chip = (v: Show, label: string) => (
    <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: show === v }} onPress={() => setShow(v)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: show === v ? c.primary : c.border, backgroundColor: show === v ? c.primary : 'transparent' }}>
      <Txt size={13} weight="700" color={show === v ? c.onPrimary : c.text}>{label}</Txt>
    </Pressable>
  );
  return (
    <Screen tabs refreshing={q.isRefetching || er.isRefetching} onRefresh={() => { q.refetch(); er.refetch(); }}>
      <H1>Your orders</H1>
      <ErrandsBanner onPress={() => setAsking(true)} />
      <ErrorNote error={q.error ?? er.error} onRetry={() => { q.refetch(); er.refetch(); }} />
      <Row gap={8} style={{ marginTop: 20, marginBottom: 12 }}>
        {chip('all', 'All')}
        {chip('orders', 'Shop orders')}
        {chip('errands', 'Errands')}
      </Row>
      {loading ? <Loading /> : null}
      {!loading && !rows.length ? (
        <Empty
          icon={show === 'errands' ? <Bike size={36} color={c.primary} /> : <Receipt size={36} color={c.primary} />}
          action={show === 'errands' ? undefined : <Button title="Start shopping" onPress={() => router.navigate('/')} />}
          title={show === 'errands' ? 'No errands yet' : 'No orders yet'}
          body={show === 'errands' ? 'Ask a rider to buy something for you, and it shows here.' : 'Your orders and errands show here once you place them.'}
        />
      ) : null}
      <View style={{ gap: 10 }}>
        {rows.map((r) => (r.kind === 'order' ? <OrderRow key={r.o.id} o={r.o} shop={shopName.get(r.o.vendorId)} /> : <ErrandRow key={r.e.id} e={r.e} />))}
      </View>
      <ErrandRequestSheet visible={asking} onClose={() => setAsking(false)} />
    </Screen>
  );
}

type BookingView = { id: string; serviceName: string; providerName: string; startsAt: string; status: string; total: number; location: string };

function Bookings() {
  const q = useGet<{ bookings: BookingView[] }>(['bookings'], '/api/bookings');
  const { c } = useSide();
  const now = Date.now();
  const list = q.data?.bookings ?? [];
  const upcoming = list.filter((b) => ['Scheduled', 'Requested', 'Confirmed'].includes(b.status)).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const past = list.filter((b) => !upcoming.includes(b));
  const item = (b: BookingView) => {
    const s = BOOKING_STATUS[b.status] ?? { label: b.status, tone: 'neutral' as const };
    return (
      <Card key={b.id} onPress={() => router.push(`/booking/${b.id}`)} style={{ marginBottom: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt weight="700" numberOfLines={1} style={{ flex: 1 }}>{b.serviceName}</Txt>
          <Pill label={s.label} tone={s.tone} />
        </Row>
        <Txt size={13} muted>{b.providerName}</Txt>
        <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
          <Txt size={14} weight="600" color={+new Date(b.startsAt) > now ? c.text : c.muted}>{when(b.startsAt)}</Txt>
          <Txt size={14}>{naira(b.total)}</Txt>
        </Row>
      </Card>
    );
  };
  return (
    <Screen tabs refreshing={q.isRefetching} onRefresh={q.refetch}>
      <H1>Your bookings</H1>
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading /> : null}
      {!q.isLoading && !list.length ? <Empty icon={<CalendarCheck size={36} color={c.primary} />} title="No bookings yet" body="Book a service and it shows here, with your code for the end of the job." /> : null}
      {upcoming.length ? <Txt weight="700" muted style={{ marginTop: 16, marginBottom: 8 }}>COMING UP</Txt> : null}
      {upcoming.map(item)}
      {past.length ? <Txt weight="700" muted style={{ marginTop: 16, marginBottom: 8 }}>PAST</Txt> : null}
      {past.map(item)}
    </Screen>
  );
}

export default function Activity() {
  const { side } = useSide();
  const { user } = useSession();
  if (!user) return <SignInPrompt title={side === 'shop' ? 'Your orders' : 'Your bookings'} body="Sign in to see and track them." />;
  return side === 'shop' ? <Orders /> : <Bookings />;
}
