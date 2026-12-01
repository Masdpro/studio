import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Minus, Plus } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { Button, Card, Divider, ErrorNote, Loading, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { font, radius } from '@/lib/theme';
import type { Product } from '@/lib/types';

type StockRow = { location: string; color: string; size: string; quantity: number };
type HistoryEntry = { change: number; quantityAfter: number; reason: string; createdAt: string; location: string; color: string; size: string };
type StockData = { rows: StockRow[]; locations: Record<string, string>; history: HistoryEntry[] };

const REASON: Record<string, string> = {
  order: 'Order placed',
  cancelled: 'Order cancelled (put back)',
  adjusted: 'Changed by hand',
  counted: 'Stock count',
  sold_out: 'Marked sold out',
};

const keyOf = (location: string, color: string, size: string) => `${location}\u0000${color.toLowerCase()}\u0000${size.toLowerCase()}`;

/**
 * How a product's stock is counted: not at all, one number, or per colour, size and branch. Also the
 * low-stock alert level and the recent changes. The same as the stock window on the website.
 */
export default function ProductStock() {
  const { id, track: startTracking } = useLocalSearchParams<{ id: string; track?: string }>();
  const c = useColors('shop');
  const qc = useQueryClient();
  const products = useGet<{ products: Product[] }>(['vendor-products'], '/api/vendor/products');
  const product = products.data?.products.find((p) => p.id === id);
  const q = useGet<StockData>(['vendor-stock', id], `/api/vendor/products/${id}/stock`);

  const [track, setTrack] = useState(true);
  const [byColor, setByColor] = useState(false);
  const [bySize, setBySize] = useState(false);
  const [byBranch, setByBranch] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [lowAt, setLowAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!q.data) return;
    const rows = q.data.rows ?? [];
    setByColor(rows.some((r) => r.color !== ''));
    setBySize(rows.some((r) => r.size !== ''));
    setByBranch(new Set(rows.map((r) => r.location)).size > 1);
    setCounts(Object.fromEntries(rows.map((r) => [keyOf(r.location, r.color, r.size), String(r.quantity)])));
    setTrack(rows.length > 0 || startTracking === '1');
  }, [q.data, startTracking]);
  useEffect(() => {
    if (product) setLowAt(product.lowStockAt != null ? String(product.lowStockAt) : '');
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const locations = q.data?.locations ?? { main: 'Main shop' };
  const colors = product?.colors ?? [];
  const sizes = product?.sizes ?? [];
  // A branch-only product is always counted at its branch; otherwise the main shop plus any branches.
  const allLocations = useMemo(() => {
    if (product?.branchId) return [product.branchId];
    return Object.keys(locations).sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : (locations[a] ?? '').localeCompare(locations[b] ?? '')));
  }, [locations, product?.branchId]);
  const canSplitBranch = !product?.branchId && allLocations.length > 1;
  const shownLocations = byBranch ? allLocations : [product?.branchId ?? allLocations.find((l) => l === 'main') ?? allLocations[0] ?? 'main'];
  const colorList = byColor && colors.length ? colors : [''];
  const sizeList = bySize && sizes.length ? sizes : [''];

  const valueFor = (loc: string, co: string, s: string) => counts[keyOf(loc, co, s)] ?? '';
  const setValue = (loc: string, co: string, s: string, v: string) => setCounts((prev) => ({ ...prev, [keyOf(loc, co, s)]: v.replace(/[^0-9]/g, '').slice(0, 7) }));
  const bump = (loc: string, co: string, s: string, d: number) => setValue(loc, co, s, String(Math.max(0, (Number(valueFor(loc, co, s)) || 0) + d)));
  const total = shownLocations.reduce((n, loc) => n + colorList.reduce((m, co) => m + sizeList.reduce((k, s) => k + (Number(valueFor(loc, co, s)) || 0), 0), 0), 0);

  const save = async () => {
    const rows = track
      ? shownLocations.flatMap((location) => colorList.flatMap((color) => sizeList.map((size) => ({ location, color, size, quantity: Number(valueFor(location, color, size)) || 0 }))))
      : null;
    setSaving(true);
    setErr(null);
    try {
      await api(`/api/vendor/products/${id}/stock`, { method: 'PUT', body: { rows, lowStockAt: lowAt.trim() === '' ? null : Number(lowAt) } });
      await Promise.all([qc.invalidateQueries({ queryKey: ['vendor-products'] }), qc.invalidateQueries({ queryKey: ['vendor-stock'] }), qc.invalidateQueries({ queryKey: ['vendor-restock'] })]);
      router.back();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const Toggle = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
      <Txt side="shop" weight="600">{label}</Txt>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.border }} />
    </Row>
  );

  // A plain function (not a component) so the number box keeps focus while typing.
  const counter = (loc: string, co: string, s: string, label: string) => (
    <Row key={keyOf(loc, co, s)} style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
      <Txt side="shop" weight="600" style={{ flex: 1 }} numberOfLines={1}>{label}</Txt>
      <Row gap={6}>
        <Pressable accessibilityLabel="One less" onPress={() => bump(loc, co, s, -1)} style={{ width: 38, height: 38, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          <Minus color={c.text} size={16} />
        </Pressable>
        <TextInput
          accessibilityLabel={`Stock ${label}`}
          keyboardType="number-pad"
          value={valueFor(loc, co, s)}
          onChangeText={(v) => setValue(loc, co, s, v)}
          placeholder="0"
          placeholderTextColor={c.muted}
          style={{ width: 64, height: 38, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, textAlign: 'center', color: c.text, ...font('700'), fontSize: 15 }}
        />
        <Pressable accessibilityLabel="One more" onPress={() => bump(loc, co, s, 1)} style={{ width: 38, height: 38, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          <Plus color={c.text} size={16} />
        </Pressable>
      </Row>
    </Row>
  );

  const loading = q.isLoading || products.isLoading;
  return (
    <Screen
      side="shop"
      edges={[]}
      footer={!loading && q.data ? <Button side="shop" title={track ? `Save stock (${total})` : 'Save: always available'} loading={saving} onPress={save} /> : undefined}
    >
      <Stack.Screen options={{ title: product ? `Stock · ${product.name}` : 'Stock' }} />
      <ErrorNote error={err ? new Error(err) : q.error} onRetry={q.refetch} />
      {loading ? <Loading side="shop" /> : null}
      {q.data && product ? (
        <>
          <Txt side="shop" muted size={13} style={{ marginBottom: 12 }}>
            Count what you have, and Closebuy takes units off as orders come in and puts them back if an order is cancelled.
          </Txt>
          <Card side="shop">
            <Toggle label="Track stock" value={track} onChange={setTrack} />
            <Txt side="shop" muted size={12}>Off: always available to order. On: shoppers see “Only 3 left” and can’t order more than you have.</Txt>
          </Card>

          {track ? (
            <>
              {colors.length || sizes.length || canSplitBranch ? (
                <Card side="shop" style={{ marginTop: 12 }}>
                  <Txt side="shop" weight="700" style={{ marginBottom: 4 }}>Count separately for each…</Txt>
                  {colors.length ? <Toggle label="Colour" value={byColor} onChange={setByColor} /> : null}
                  {sizes.length ? <Toggle label="Size" value={bySize} onChange={setBySize} /> : null}
                  {canSplitBranch ? <Toggle label="Branch" value={byBranch} onChange={setByBranch} /> : null}
                  {canSplitBranch && !byBranch ? <Txt side="shop" muted size={12}>Off: one shared count serves your main shop and every branch.</Txt> : null}
                </Card>
              ) : null}

              {shownLocations.map((loc) => (
                <Card side="shop" key={loc} style={{ marginTop: 12 }}>
                  {byBranch || product.branchId ? <Txt side="shop" weight="800" style={{ marginBottom: 4 }}>{locations[loc] ?? 'Branch'}</Txt> : null}
                  {colorList.flatMap((co) => sizeList.map((s) => counter(loc, co, s, [co, s].filter(Boolean).join(' / ') || 'Units in stock')))}
                </Card>
              ))}

              <Card side="shop" style={{ marginTop: 12 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt side="shop" weight="600" style={{ flex: 1 }}>Alert me when stock falls to</Txt>
                  <TextInput
                    keyboardType="number-pad"
                    value={lowAt}
                    onChangeText={(v) => setLowAt(v.replace(/[^0-9]/g, '').slice(0, 6))}
                    placeholder="5"
                    placeholderTextColor={c.muted}
                    style={{ width: 64, height: 38, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, textAlign: 'center', color: c.text, ...font('700'), fontSize: 15 }}
                  />
                </Row>
              </Card>
            </>
          ) : null}

          {q.data.history.length ? (
            <Card side="shop" style={{ marginTop: 12 }}>
              <Txt side="shop" weight="800" style={{ marginBottom: 6 }}>Recent changes</Txt>
              {q.data.history.slice(0, 15).map((h, i) => {
                const what = [h.color, h.size].filter(Boolean).join(' / ');
                const where = Object.keys(locations).length > 1 ? h.location : '';
                return (
                  <View key={i}>
                    {i ? <Divider /> : null}
                    <Row style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Txt side="shop" weight="600" size={14}>{REASON[h.reason] ?? h.reason}</Txt>
                        <Txt side="shop" muted size={12}>{[what, where, new Date(h.createdAt).toLocaleString()].filter(Boolean).join(' · ')}</Txt>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Txt side="shop" weight="700" color={h.change > 0 ? c.success : h.change < 0 ? c.danger : c.text}>{h.change > 0 ? `+${h.change}` : String(h.change)}</Txt>
                        <Txt side="shop" muted size={12}>{h.quantityAfter} left</Txt>
                      </View>
                    </Row>
                  </View>
                );
              })}
            </Card>
          ) : null}
          <View style={{ height: 16 }} />
        </>
      ) : null}
    </Screen>
  );
}
