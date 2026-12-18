import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Minus, PackageCheck, Plus, Search, Zap } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { priceOf } from '@/components/cards';
import { Button, Card, Chip, Empty, ErrorNote, Img, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useRoleApproval } from '@/lib/business';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';
import { font, naira, palettes, radius } from '@/lib/theme';
import type { Product } from '@/lib/types';

type Filter = 'all' | 'restock' | 'sold_out' | 'paused' | 'untracked';
type StockRow = { location: string; color: string; size: string; quantity: number };
type Overview = { rows: Record<string, StockRow[]>; locations: Record<string, string>; restock: { id: string }[] };

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'restock', label: 'Needs restocking' },
  { id: 'sold_out', label: 'Sold out' },
  { id: 'paused', label: 'Paused' },
  { id: 'untracked', label: 'Not tracked' },
];

/** The shop's (or branch's) products with stock at a glance: quick +/- counts, filters for what needs attention, pause and sold out. */
export default function VendorProducts() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const c = useColors('shop');
  const { has } = useSession();
  const isBranch = has('branch') && !has('vendor');
  // Until the store is approved, products are saved hidden and can't be shown (branches belong to approved stores).
  const approval = useRoleApproval('vendor');
  const hidden = !isBranch && !!approval && !approval.mayTrade;
  const qc = useQueryClient();
  const q = useGet<{ products: Product[] }>(['vendor-products'], '/api/vendor/products');
  const stock = useGet<Overview>(['vendor-restock'], '/api/vendor/stock');
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.id === params.filter) ? (params.filter as Filter) : 'all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { void q.refetch(); void stock.refetch(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps

  const products = q.data?.products ?? [];
  const restockIds = useMemo(() => new Set(stock.data?.restock.map((r) => r.id) ?? []), [stock.data]);
  const counts: Record<Filter, number> = {
    all: products.length,
    restock: products.filter((p) => restockIds.has(p.id)).length,
    sold_out: products.filter((p) => p.stock === 0).length,
    paused: products.filter((p) => p.paused).length,
    untracked: products.filter((p) => p.stock == null).length,
  };
  const list = products.filter((p) => {
    if (query && !`${p.name} ${p.category ?? ''}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (filter === 'restock') return restockIds.has(p.id);
    if (filter === 'sold_out') return p.stock === 0;
    if (filter === 'paused') return !!p.paused;
    if (filter === 'untracked') return p.stock == null;
    return true;
  });

  const rowsOf = (p: Product) => stock.data?.rows[p.id] ?? [];
  // One plain count (no colour/size/branch split) can be changed right here in the list.
  const isSimple = (p: Product) => p.stock != null && rowsOf(p).length === 1 && rowsOf(p)[0].color === '' && rowsOf(p)[0].size === '';
  const splitLabel = (p: Product) => {
    const rows = rowsOf(p);
    const parts = [rows.some((r) => r.color) && 'colour', rows.some((r) => r.size) && 'size', new Set(rows.map((r) => r.location)).size > 1 && 'branch'].filter(Boolean);
    return parts.length ? `by ${parts.join(', ')}` : '';
  };

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['vendor-products'] }), qc.invalidateQueries({ queryKey: ['vendor-restock'] })]);
  const run = async (p: Product, fn: () => Promise<unknown>) => {
    setErr(null);
    setBusy(p.id);
    try {
      await fn();
      await refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };
  const act = (p: Product, action: 'pause' | 'resume' | 'sold_out') => run(p, () => api('/api/vendor/products/actions', { body: { ids: [p.id], action } }));
  const adjust = (p: Product, delta: number) => run(p, () => api(`/api/vendor/products/${p.id}/stock`, { method: 'PATCH', body: { delta } }));
  const setCount = (p: Product, value: string) => {
    const n = Number(value);
    if (value.trim() === '' || !Number.isInteger(n) || n < 0 || n === p.stock) return;
    const row = rowsOf(p)[0];
    void run(p, () => api(`/api/vendor/products/${p.id}/stock`, { method: 'PUT', body: { rows: [{ location: row?.location ?? 'main', quantity: n }] } }));
  };

  const box = { width: 34, height: 34, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <Screen side="shop" edges={[]} refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); void stock.refetch(); }}>
      <Stack.Screen options={{ title: 'Products' }} />
      <Row gap={8}>
        <Button side="shop" title="Add product" icon={<Plus color={palettes.shop.onPrimary} size={18} />} onPress={() => router.push('/vendor/product/new')} style={{ flex: 1 }} />
        {!isBranch ? <Button side="shop" kind="secondary" title="Quick add" icon={<Zap color={c.text} size={16} />} onPress={() => router.push('/vendor/quick-add')} style={{ flex: 1 }} /> : null}
      </Row>
      <Row gap={8} style={{ marginTop: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: radius.md, paddingHorizontal: 12 }}>
        <Search color={c.muted} size={16} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search your products" placeholderTextColor={c.muted} style={{ flex: 1, paddingVertical: 11, color: c.text, ...font('500'), fontSize: 15 }} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12, flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map((f) => <Chip side="shop" key={f.id} label={`${f.label}${counts[f.id] ? ` · ${counts[f.id]}` : ''}`} active={filter === f.id} onPress={() => setFilter(f.id)} />)}
      </ScrollView>
      {hidden ? (
        <Card side="shop" style={{ marginBottom: 12 }}>
          <Txt side="shop" weight="700">Hidden until your store is approved</Txt>
          <Txt side="shop" size={13} muted style={{ marginTop: 4 }}>Add as many products as you like now. Buyers can’t see them yet; once Closebuy approves your store, you can show them.</Txt>
        </Card>
      ) : null}
      <ErrorNote error={err ? new Error(err) : q.error} />
      {q.isLoading ? <Loading side="shop" /> : null}
      {q.data && !list.length ? <Empty title={products.length ? 'No products here' : 'No products yet'} body={products.length ? undefined : 'Add your first product, or use Quick add to pick from common items.'} /> : null}
      <View style={{ gap: 10 }}>
        {list.map((p) => {
          const low = restockIds.has(p.id);
          return (
            <Card side="shop" key={p.id} onPress={() => router.push(`/vendor/product/${p.id}`)}>
              <Row gap={12} style={{ alignItems: 'flex-start' }}>
                <Img uri={p.imageUrl} style={{ width: 60, height: 60, opacity: p.paused ? 0.5 : 1 }} />
                <View style={{ flex: 1 }}>
                  <Txt side="shop" weight="700" numberOfLines={1}>{p.name}</Txt>
                  <Txt side="shop" size={13}>{naira(priceOf(p))}</Txt>
                  <Row style={{ marginTop: 4, flexWrap: 'wrap' }}>
                    {p.paused ? <Pill label={hidden ? 'Hidden until approved' : 'Paused'} /> : p.stock === 0 ? <Pill label="Sold out" tone="bad" /> : <Pill label="Live" tone="good" />}
                    {low && p.stock !== 0 ? <Pill label="Low stock" tone="warn" /> : null}
                    {p.isAwoof ? <Pill label="Awoof" tone="warn" /> : null}
                  </Row>
                </View>
              </Row>
              <Row gap={8} style={{ marginTop: 10, alignItems: 'center' }}>
                {isSimple(p) ? (
                  <Row gap={6} style={{ flex: 1 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel="One less" disabled={busy === p.id || !p.stock} onPress={() => adjust(p, -1)} style={box}><Minus color={c.text} size={15} /></Pressable>
                    <TextInput
                      key={`${p.id}-${p.stock}`}
                      accessibilityLabel={`Stock for ${p.name}`}
                      keyboardType="number-pad"
                      defaultValue={String(p.stock)}
                      onEndEditing={(e) => setCount(p, e.nativeEvent.text)}
                      style={{ width: 56, height: 34, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, textAlign: 'center', color: c.text, backgroundColor: c.card, ...font('700'), fontSize: 15 }}
                    />
                    <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={busy === p.id} onPress={() => adjust(p, 1)} style={box}><Plus color={c.text} size={15} /></Pressable>
                    <Txt side="shop" muted size={12}>in stock</Txt>
                  </Row>
                ) : (
                  <Txt side="shop" size={13} style={{ flex: 1 }} muted={p.stock == null}>
                    {p.stock == null ? 'Stock not tracked' : `${p.stock} in stock ${splitLabel(p)}`}
                  </Txt>
                )}
                <Button side="shop" small kind="ghost" title={p.stock == null ? 'Track' : 'Stock'} icon={<PackageCheck color={c.text} size={14} />} onPress={() => router.push(`/vendor/stock/${p.id}${p.stock == null ? '?track=1' : ''}`)} />
              </Row>
              <Row gap={8} style={{ marginTop: 8 }}>
                <Button side="shop" small kind="secondary" title={p.paused ? (hidden ? 'Hidden' : 'Resume') : 'Pause'} disabled={busy === p.id || (p.paused && hidden)} onPress={() => act(p, p.paused ? 'resume' : 'pause')} style={{ flex: 1 }} />
                {p.stock !== 0 ? <Button side="shop" small kind="secondary" title="Mark sold out" disabled={busy === p.id} onPress={() => act(p, 'sold_out')} style={{ flex: 1 }} /> : <Button side="shop" small kind="secondary" title="Restock" onPress={() => router.push(`/vendor/stock/${p.id}`)} style={{ flex: 1 }} />}
              </Row>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
