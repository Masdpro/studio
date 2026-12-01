import { router, Stack } from 'expo-router';
import { AlertTriangle, BarChart3, ThumbsUp, ChevronRight, ClipboardList, GitBranch, MapPin, Package, Store, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { QuickTour, TourButton, useQuickTour } from '@/components/QuickTour';
import { ApprovalBanner, Stat } from '@/components/Stat';
import { Card, Img, ListItem, Row, Screen, Txt } from '@/components/ui';
import { useRoleApproval } from '@/lib/business';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { naira } from '@/lib/theme';
import type { Order } from '@/lib/types';

export default function VendorHome() {
  const c = useColors('shop');
  const tour = useQuickTour('vendor');
  const approval = useRoleApproval('vendor');
  const stats = useGet<{ total: { orders: number; revenue: number; completed: number; cancelled: number } }>(['vendor-analytics'], '/api/vendor/analytics');
  const orders = useGet<{ orders: Order[] }>(['vendor-orders', 'vendor'], '/api/orders?as=vendor', { refetchInterval: 30000 });
  const profile = useGet<{ vendor: { latitude?: number | null } | null }>(['vendor-profile'], '/api/vendor/profile');
  const noPin = !!profile.data?.vendor && profile.data.vendor.latitude == null;
  const products = useGet<{ products: { stock?: number; paused?: boolean; lowStockAt?: number }[] }>(['vendor-products'], '/api/vendor/products');
  const stock = useGet<{ restock: { id: string; name: string; imageUrl: string; stock: number; emptyParts: number }[] }>(['vendor-restock'], '/api/vendor/stock');
  const restock = stock.data?.restock ?? [];
  const waiting = orders.data?.orders.filter((o) => o.status === 'Pending').length ?? 0;
  const preparing = orders.data?.orders.filter((o) => o.status === 'Processing').length ?? 0;
  const low = restock.length;
  const chev = <ChevronRight color={c.muted} size={18} />;
  return (
    <Screen side="shop" edges={[]} refreshing={orders.isRefetching} onRefresh={() => { orders.refetch(); stats.refetch(); products.refetch(); stock.refetch(); }}>
      <Stack.Screen options={{ title: 'My store', headerRight: () => <TourButton kind="vendor" /> }} />
      <QuickTour kind="vendor" visible={tour.open} onClose={tour.close} />
      <ApprovalBanner side="shop" status={approval?.approvalStatus} note={approval?.approvalNote} onPress={() => router.push('/verification')} />
      {noPin ? (
        <Card side="shop" onPress={() => router.push('/vendor/profile')} style={{ marginTop: 12, borderColor: c.primary }}>
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <MapPin color={c.primary} size={20} />
            <Txt side="shop" style={{ flex: 1 }}>
              <Txt side="shop" weight="700">Drop your shop pin. </Txt>
              Buyers near you see you first. Tap to add it in Store details.
            </Txt>
          </Row>
        </Card>
      ) : null}
      {restock.length ? (
        <Card side="shop" onPress={() => router.push('/vendor/products?filter=restock')} style={{ marginTop: 12, borderColor: c.primary }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={8}><AlertTriangle color={c.primary} size={18} /><Txt side="shop" weight="800">{restock.length} to restock</Txt></Row>
            <Txt side="shop" weight="700" color={c.primary}>Restock</Txt>
          </Row>
          {restock.slice(0, 4).map((i) => (
            <Row key={i.id} gap={10} style={{ marginTop: 10 }}>
              <Img uri={i.imageUrl} style={{ width: 36, height: 36 }} />
              <View style={{ flex: 1 }}>
                <Txt side="shop" size={14} weight="600" numberOfLines={1}>{i.name}</Txt>
                <Txt side="shop" size={12} color={i.stock === 0 ? c.danger : c.muted}>
                  {i.stock === 0 ? 'Sold out' : `${i.stock} left`}
                  {i.stock > 0 && i.emptyParts > 0 ? ` · ${i.emptyParts} option${i.emptyParts === 1 ? '' : 's'} sold out` : ''}
                </Txt>
              </View>
            </Row>
          ))}
          {restock.length > 4 ? <Txt side="shop" muted size={12} style={{ marginTop: 8 }}>and {restock.length - 4} more</Txt> : null}
        </Card>
      ) : null}
      <Row style={{ flexWrap: 'wrap', marginTop: 12 }} gap={10}>
        <Stat side="shop" label="New orders" value={waiting} tone={waiting ? 'warn' : undefined} />
        <Stat side="shop" label="Preparing" value={preparing} />
        <Stat side="shop" label="Sales" value={naira(stats.data?.total.revenue ?? 0)} />
        <Stat side="shop" label="Low on stock" value={low} tone={low ? 'warn' : undefined} />
      </Row>
      <Card side="shop" style={{ marginTop: 16 }}>
        <ListItem icon={<ClipboardList color={c.text} size={20} />} title="Orders" detail={waiting ? `${waiting} waiting for you` : 'Accept, prepare and hand over'} onPress={() => router.push('/vendor/orders')} right={chev} />
        <ListItem icon={<Package color={c.text} size={20} />} title="Products" detail={`${products.data?.products.length ?? '…'} products`} onPress={() => router.push('/vendor/products')} right={chev} />
        <ListItem icon={<Store color={c.text} size={20} />} title="Store details" detail="Name, photo, address and hours" onPress={() => router.push('/vendor/profile')} right={chev} />
        <ListItem icon={<GitBranch color={c.text} size={20} />} title="Branches" detail="Other locations, their pins and logins" onPress={() => router.push('/vendor/branches')} right={chev} />
        <ListItem icon={<ThumbsUp color={c.text} size={20} />} title="Reviews" detail="What customers say about your shop" onPress={() => router.push('/vendor/reviews')} right={chev} />
        <ListItem icon={<BarChart3 color={c.text} size={20} />} title="Sales" detail="Orders and revenue by branch, last 30 days" onPress={() => router.push('/vendor/sales')} right={chev} />
        <ListItem icon={<Wallet color={c.text} size={20} />} title="Earnings and withdrawals" onPress={() => router.push('/withdraw')} right={chev} />
      </Card>
      <View style={{ height: 10 }} />
    </Screen>
  );
}
