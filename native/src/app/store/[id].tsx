import { Stack, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { Clock, MapPin, Phone } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ProductCard, RegisteredBadge, useGridWidth, useQuickAdd } from '@/components/cards';
import { ReviewList, ReviewScore, type ReviewItem, type ReviewSummary } from '@/components/Reviews';
import { Card, Chip, Empty, ErrorNote, H1, Img, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useShop } from '@/lib/shop';
import { useColors } from '@/lib/side';

export default function StoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useShop(id);
  const c = useColors('shop');
  const w = useGridWidth();
  const quick = useQuickAdd();
  const [branch, setBranch] = useState<string>('all');
  const v = q.data?.vendor;
  const reviews = useGet<{ summary: ReviewSummary; reviews: ReviewItem[] }>(['shop-reviews', id], `/api/vendors/${id}/reviews?limit=10`);
  const products = useMemo(() => (q.data?.products ?? []).filter((p) => branch === 'all' || (branch === 'main' ? !p.branchId : p.branchId === branch)), [q.data, branch]);
  return (
    <Screen side="shop" edges={[]} padded={false} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: v?.businessName ?? 'Shop' }} />
      {q.isLoading ? <Loading side="shop" /> : null}
      <View style={{ paddingHorizontal: 16 }}>
        <ErrorNote error={q.error} onRetry={q.refetch} />
      </View>
      {v ? (
        <View>
          {v.imageUrl ? <Img uri={v.imageUrl} style={{ width: '100%', height: 180 }} radius={0} /> : null}
          <View style={{ padding: 16, gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <H1 side="shop" style={{ flex: 1, fontSize: 22 }}>{v.businessName}</H1>
              {v.status ? <Pill label={v.status} tone={v.status === 'Open' ? 'good' : 'warn'} /> : null}
            </Row>
            {v.registered ? <RegisteredBadge /> : null}
            <ReviewScore summary={reviews.data?.summary} />
            <Row gap={6}><MapPin size={14} color={c.muted} /><Txt side="shop" size={14} muted style={{ flex: 1 }}>{v.streetAddress}, {v.city}</Txt></Row>
            {v.operatingHours ? <Row gap={6}><Clock size={14} color={c.muted} /><Txt side="shop" size={14} muted>{v.operatingHours}</Txt></Row> : null}
            {v.phone ? (
              <Row gap={6}>
                <Phone size={14} color={c.muted} />
                <Txt side="shop" size={14} muted style={{ flex: 1 }}>{v.phone}</Txt>
                <Chip side="shop" label="Call" onPress={() => Linking.openURL(`tel:${v.phone}`)} />
              </Row>
            ) : null}
            {q.data!.branches.length ? (
              <Row style={{ flexWrap: 'wrap', rowGap: 8, marginTop: 8 }}>
                <Chip side="shop" label="All" active={branch === 'all'} onPress={() => setBranch('all')} />
                <Chip side="shop" label="Main shop" active={branch === 'main'} onPress={() => setBranch('main')} />
                {q.data!.branches.map((b) => <Chip side="shop" key={b.id} label={b.name} active={branch === b.id} onPress={() => setBranch(b.id)} />)}
              </Row>
            ) : null}
          </View>
          <Row gap={12} style={{ flexWrap: 'wrap', paddingHorizontal: 16, rowGap: 16, alignItems: 'flex-start' }}>
            {products.map((p) => <ProductCard key={p.id} p={p} width={w} onAdd={quick.add} added={quick.added === p.id} />)}
          </Row>
          {!products.length ? <Empty title="No products here yet" /> : null}
          {reviews.data?.reviews.some((r) => r.comment) ? (
            <View style={{ padding: 16 }}>
              <Txt side="shop" weight="800" size={17} style={{ marginBottom: 6 }}>What customers say</Txt>
              <Card side="shop"><ReviewList reviews={reviews.data.reviews} /></Card>
            </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
