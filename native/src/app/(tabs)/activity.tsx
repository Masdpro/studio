import { router } from 'expo-router';
import { Bike, ChevronRight, PackageCheck, ShoppingBag, Store, Truck } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Card, Empty, ErrorNote, H1, Img, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { BOOKING_STATUS, orderStatus, when } from '@/lib/format';
import { useCatalog, useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { naira, radius } from '@/lib/theme';
import type { Order } from '@/lib/types';

/** The errands shortcut: a rider buys and brings anything, from any shop or market. */
function ErrandsBanner() {
  const { c } = useSide();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Errands: ask a rider to buy for you"
      onPress={() => router.push('/errands')}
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

function Orders() {
  const q = useGet<{ orders: Order[] }>(['orders'], '/api/orders');
  const { data: catalog } = useCatalog();
  const shopName = new Map((catalog?.vendors ?? []).map((v) => [v.id, v.businessName]));
  const orders = [...(q.data?.orders ?? [])].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  return (
    <Screen tabs refreshing={q.isRefetching} onRefresh={q.refetch}>
      <H1>Your orders</H1>
      <ErrandsBanner />
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading /> : null}
      {!q.isLoading && !orders.length ? <Empty title="No orders yet" body="Your orders show here once you check out." /> : null}
      {orders.length ? <Txt weight="700" muted size={13} style={{ marginTop: 22, marginBottom: 10, letterSpacing: 0.4 }}>RECENT ORDERS</Txt> : null}
      <View style={{ gap: 10 }}>
        {orders.map((o) => <OrderRow key={o.id} o={o} shop={shopName.get(o.vendorId)} />)}
      </View>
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
      {!q.isLoading && !list.length ? <Empty title="No bookings yet" body="Book a service and it shows here, with your code for the end of the job." /> : null}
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
