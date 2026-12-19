import { router, Stack } from 'expo-router';
import { Clock, SearchX, TrendingUp, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { PressScale } from '@/components/motion';
import { storage } from '@/lib/storage';
import { ProductCard, ProviderCard, useGridWidth, useQuickAdd } from '@/components/cards';
import { Card, Empty, Field, Row, Screen, Txt } from '@/components/ui';
import { useCatalog } from '@/lib/query';
import { useProviderDistances, useShopDistances } from '@/lib/distance';
import { categoryLabel } from '@/lib/service-categories';
import { useSide } from '@/lib/side';

const RECENT_KEY = 'closebuy.recent-searches';

/** A tappable search suggestion. */
function Suggestion({ label, icon, onPress, onRemove }: { label: string; icon: React.ReactNode; onPress: () => void; onRemove?: () => void }) {
  const { c } = useSide();
  return (
    <PressScale accessibilityRole="button" scaleTo={0.95} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingLeft: 12, paddingRight: onRemove ? 8 : 14, borderRadius: 999, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
      {icon}
      <Txt size={13} weight="600" numberOfLines={1}>{label}</Txt>
      {onRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} hitSlop={8} onPress={onRemove}>
          <X size={14} color={c.muted} />
        </Pressable>
      ) : null}
    </PressScale>
  );
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (text: string, w: string[]) => {
  const t = text.toLowerCase();
  return w.every((x) => t.includes(x));
};

export default function Search() {
  const { side } = useSide();
  const { data } = useCatalog();
  const { c } = useSide();
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    storage.get(RECENT_KEY).then((v) => { try { setRecent(v ? JSON.parse(v) : []); } catch { /* ignore */ } });
  }, []);
  const saveRecent = (list: string[]) => {
    setRecent(list);
    void storage.set(RECENT_KEY, JSON.stringify(list));
  };
  const remember = (text: string) => {
    const t = text.trim();
    if (t.length < 2) return;
    saveRecent([t, ...recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8));
  };
  // Ideas before typing: a few things people can find here right now.
  const ideas = useMemo(() => {
    if (!data) return [];
    const names = side === 'shop' ? data.products.map((p) => p.name) : data.providers.flatMap((p) => p.services.map((s) => s.name));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const n of names) {
      const short = n.split(/[(,]/)[0].trim().split(/\s+/).slice(0, 3).join(' ');
      const k = short.toLowerCase();
      if (short.length < 3 || seen.has(k)) continue;
      seen.add(k);
      out.push(short);
      if (out.length >= 8) break;
    }
    return out;
  }, [data, side]);
  const w = useGridWidth();
  const quick = useQuickAdd();
  const ws = words(q);
  const res = useMemo(() => {
    if (!data || !ws.length) return null;
    if (side === 'shop') {
      return {
        products: data.products.filter((p) => matches(`${p.name} ${p.category ?? ''} ${p.description}`, ws)).slice(0, 60),
        vendors: data.vendors.filter((v) => matches(`${v.businessName} ${v.city} ${v.streetAddress}`, ws)).slice(0, 10),
        providers: [],
      };
    }
    return {
      products: [],
      vendors: [],
      providers: data.providers.filter((p) => matches(`${p.businessName} ${categoryLabel(p.category)} ${p.tagline ?? ''} ${p.area} ${p.city} ${p.services.map((s) => s.name).join(' ')}`, ws)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, q, side]);
  const vendorById = new Map((data?.vendors ?? []).map((v) => [v.id, v]));
  const distances = useShopDistances();
  const proKm = useProviderDistances();
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: 'Search' }} />
      <Field autoFocus value={q} onChangeText={setQ} onSubmitEditing={() => remember(q)} placeholder={side === 'shop' ? 'Rice, phone charger, Ankara…' : 'Braids, plumber, tutor…'} returnKeyType="search" clearButtonMode="while-editing" />
      {!ws.length ? (
        <View style={{ gap: 20, marginTop: 4 }}>
          {recent.length ? (
            <View style={{ gap: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt weight="700" muted size={12}>RECENT</Txt>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => saveRecent([])}><Txt size={12} weight="700" color={c.primary}>Clear</Txt></Pressable>
              </Row>
              <Row style={{ flexWrap: 'wrap', rowGap: 8 }}>
                {recent.map((r) => <Suggestion key={r} label={r} icon={<Clock size={14} color={c.muted} />} onPress={() => setQ(r)} onRemove={() => saveRecent(recent.filter((x) => x !== r))} />)}
              </Row>
            </View>
          ) : null}
          {ideas.length ? (
            <View style={{ gap: 10 }}>
              <Txt weight="700" muted size={12}>{side === 'shop' ? 'ON CLOSEBUY NOW' : 'POPULAR SERVICES'}</Txt>
              <Row style={{ flexWrap: 'wrap', rowGap: 8 }}>
                {ideas.map((i) => <Suggestion key={i} label={i} icon={<TrendingUp size={14} color={c.primary} />} onPress={() => { setQ(i); remember(i); }} />)}
              </Row>
            </View>
          ) : null}
        </View>
      ) : null}
      {res?.vendors.length ? (
        <View style={{ marginBottom: 12 }}>
          <Txt weight="700" muted size={12} style={{ marginBottom: 6 }}>SHOPS</Txt>
          {res.vendors.map((v) => (
            <Card key={v.id} style={{ marginBottom: 8 }} onPress={() => { remember(q); router.push(`/store/${v.id}`); }}>
              <Txt weight="700">{v.businessName}</Txt>
              <Txt size={13} muted>{v.city}</Txt>
            </Card>
          ))}
        </View>
      ) : null}
      {res?.products.length ? (
        <Row gap={12} style={{ flexWrap: 'wrap', rowGap: 16, alignItems: 'flex-start' }}>
          {res.products.map((p) => <ProductCard key={p.id} p={p} vendor={vendorById.get(p.vendorId)} width={w} km={distances.get(p.vendorId)} onAdd={quick.add} added={quick.added === p.id} />)}
        </Row>
      ) : null}
      {res?.providers.map((p) => <ProviderCard key={p.id} p={p} km={proKm.get(p.id)} />)}
      {res && !res.products.length && !res.vendors.length && !res.providers.length ? <Empty icon={<SearchX size={36} color={c.primary} />} title="Nothing found" body="Try a different word, or check the spelling." /> : null}
    </Screen>
  );
}
