import { useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Camera, Check, ImagePlus, Plus, Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Button, Card, Chip, Empty, ErrorNote, Field, Img, Loading, Row, Screen, Txt } from '@/components/ui';
import { api, uploadImage } from '@/lib/api';
import { tell } from '@/lib/confirm';
import { pickPhoto } from '@/lib/pick';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { font, radius } from '@/lib/theme';
import type { Product } from '@/lib/types';

type Item = { name: string; description: string; image?: string };
type Group = { id: string; label: string; items: Item[] };
type BusinessType = { id: string; label: string; blurb: string; groups: Group[] };
type Picked = { key: string; name: string; description: string; category: string; price: string; priceFrom?: 'suggested' | 'own'; imageUrl: string };
type Step = 'type' | 'items' | 'details';

const keyOf = (category: string, name: string) => `${category}::${name}`.toLowerCase();
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Quick add, as on the website: choose the kind of business, tick what you sell (or search for it),
 * then give each a price (suggested where we know one) and a photo (the catalog photo or your own).
 */
export default function QuickAdd() {
  const c = useColors('shop');
  const qc = useQueryClient();
  const catalog = useGet<{ types: BusinessType[] }>(['vendor-catalog'], '/api/vendor/catalog');
  const saved = useGet<{ businessType: string | null }>(['vendor-business-type'], '/api/vendor/business-type');
  const mine = useGet<{ products: Product[] }>(['vendor-products'], '/api/vendor/products');
  const [step, setStep] = useState<Step>('type');
  const [typeId, setTypeId] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [finder, setFinder] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const types = catalog.data?.types ?? [];
  const type = types.find((t) => t.id === typeId) ?? null;
  const group = type?.groups.find((g) => g.id === groupId) ?? type?.groups[0] ?? null;
  const existing = useMemo(() => new Set((mine.data?.products ?? []).map((p) => norm(p.name))), [mine.data]);
  const pickedKeys = useMemo(() => new Set(picked.map((p) => p.key)), [picked]);

  // Start from the business type chosen last time.
  useEffect(() => {
    if (step === 'type' && !typeId && saved.data?.businessType && types.some((t) => t.id === saved.data!.businessType)) {
      setTypeId(saved.data.businessType);
      setStep('items');
    }
  }, [saved.data, types.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseType = (t: BusinessType) => {
    setTypeId(t.id);
    setGroupId(null);
    setStep('items');
    api('/api/vendor/business-type', { method: 'PUT', body: { businessType: t.id } }).catch(() => {});
  };

  const toggle = (category: string, item: Item) => {
    const key = keyOf(category, item.name);
    setPicked((prev) => (prev.some((p) => p.key === key) ? prev.filter((p) => p.key !== key) : [...prev, { key, name: item.name, description: item.description, category, price: '', imageUrl: item.image ?? '' }]));
  };
  const addCustom = (raw: string) => {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length < 2) return;
    const category = group?.label ?? 'Other';
    if (!pickedKeys.has(keyOf(category, name))) setPicked((prev) => [...prev, { key: keyOf(category, name), name, description: name, category, price: '', imageUrl: '' }]);
    setFinder('');
  };

  // Search across every business type's products.
  const fq = finder.trim().toLowerCase();
  const hits = useMemo(() => {
    if (fq.length < 2) return [];
    const words = fq.split(/\s+/);
    const seen = new Set<string>();
    const out: { item: Item; category: string; mineType: boolean }[] = [];
    for (const t of types)
      for (const g of t.groups)
        for (const i of g.items) {
          const hay = `${i.name} ${g.label}`.toLowerCase();
          if (!words.every((w) => hay.includes(w)) || seen.has(i.name.toLowerCase())) continue;
          seen.add(i.name.toLowerCase());
          out.push({ item: i, category: g.label, mineType: t.id === typeId });
        }
    return out.sort((a, b) => Number(b.mineType) - Number(a.mineType) || Number(!!b.item.image) - Number(!!a.item.image)).slice(0, 30);
  }, [fq, types, typeId]);
  const exactHit = hits.some((h) => h.item.name.toLowerCase() === fq);

  // Suggested prices, filled in once the shop reaches the price step.
  useEffect(() => {
    if (step !== 'details') return;
    api<{ prices: Record<string, number> }>('/api/vendor/catalog-prices')
      .then(({ prices }) =>
        setPicked((prev) =>
          prev.map((p) => {
            const s = prices[norm(p.name)];
            return s && !p.price && p.priceFrom !== 'own' ? { ...p, price: String(s), priceFrom: 'suggested' } : p;
          }),
        ),
      )
      .catch(() => {});
  }, [step]);

  const update = (key: string, patch: Partial<Picked>) => setPicked((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const complete = (p: Picked) => p.name.trim().length >= 2 && Number(p.price.replace(/,/g, '')) > 0 && !!p.imageUrl;
  const ready = picked.filter(complete);

  const photo = async (p: Picked, camera: boolean) => {
    const uri = await pickPhoto({ camera, square: true });
    if (!uri) return;
    setBusy(p.key);
    try {
      const { url } = await uploadImage('/api/vendor/upload', uri);
      update(p.key, { imageUrl: url });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!ready.length) return;
    setBusy('save');
    setErr(null);
    try {
      const d = await api<{ created: number; live?: boolean }>('/api/vendor/products/bulk', {
        body: { items: ready.map((p) => ({ name: p.name.trim(), description: p.description, category: p.category, price: Number(p.price.replace(/,/g, '')), imageUrl: p.imageUrl })) },
      });
      const done = new Set(ready.map((p) => p.key));
      const left = picked.filter((p) => !done.has(p.key));
      await Promise.all([qc.invalidateQueries({ queryKey: ['vendor-products'] }), qc.invalidateQueries({ queryKey: ['catalog'] })]);
      tell(`${d.created} product${d.created === 1 ? '' : 's'} listed`, left.length ? `${left.length} still need a price or photo.` : d.live === false ? 'They’re hidden from buyers until your store is approved; you can show them after that.' : 'They are now live in your shop.');
      setPicked(left);
      if (!left.length) router.back();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };

  const tick = (on: boolean) => (
    <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: on ? 0 : 1.5, borderColor: c.border, backgroundColor: on ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Check color={c.onPrimary} size={15} /> : null}
    </View>
  );
  const itemRow = (category: string, item: Item) => {
    const on = pickedKeys.has(keyOf(category, item.name));
    const have = existing.has(norm(item.name));
    return (
      <Pressable key={`${category}|${item.name}`} onPress={() => toggle(category, item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
        {tick(on)}
        {item.image ? <Img uri={item.image} style={{ width: 40, height: 40 }} radius={radius.sm} /> : <View style={{ width: 40, height: 40, borderRadius: radius.sm, backgroundColor: c.soft }} />}
        <View style={{ flex: 1 }}>
          <Txt side="shop" weight="600" numberOfLines={1}>{item.name}</Txt>
          {have ? <Txt side="shop" size={12} muted>Already in your shop</Txt> : !item.image ? <Txt side="shop" size={12} muted>Needs your photo</Txt> : null}
        </View>
      </Pressable>
    );
  };

  const nextBar =
    picked.length && step !== 'details' ? <Button side="shop" title={`Next: set prices (${picked.length})`} onPress={() => { setFinder(''); setStep('details'); }} /> : undefined;
  const footer =
    step === 'details' ? <Button side="shop" title={ready.length ? `List ${ready.length} product${ready.length === 1 ? '' : 's'}` : 'Add a price and photo to each'} loading={busy === 'save'} disabled={!ready.length || (!!busy && busy !== 'save')} onPress={save} /> : nextBar;

  const loading = catalog.isLoading || saved.isLoading;
  return (
    <Screen side="shop" edges={[]} footer={footer}>
      <Stack.Screen options={{ title: 'Quick add' }} />
      <ErrorNote error={err ? new Error(err) : catalog.error} onRetry={catalog.refetch} />
      {loading ? <Loading side="shop" /> : null}

      {!loading && step !== 'details' ? (
        <Row gap={8} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: radius.md, paddingHorizontal: 12, marginBottom: 12 }}>
          <Search color={c.muted} size={16} />
          <TextInput
            value={finder}
            onChangeText={setFinder}
            onSubmitEditing={() => !exactHit && addCustom(finder)}
            returnKeyType="done"
            placeholder="Find a product, e.g. Indomie, jollof, iPhone 13"
            placeholderTextColor={c.muted}
            style={{ flex: 1, paddingVertical: 11, color: c.text, ...font('500'), fontSize: 15 }}
          />
          {finder ? <Pressable accessibilityLabel="Clear search" onPress={() => setFinder('')}><X color={c.muted} size={16} /></Pressable> : null}
        </Row>
      ) : null}

      {!loading && fq.length >= 2 && step !== 'details' ? (
        <Card side="shop">
          {hits.map((h) => itemRow(h.category, h.item))}
          {!exactHit ? (
            <Pressable onPress={() => addCustom(finder)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
              <Plus color={c.primary} size={18} />
              <Txt side="shop" weight="700" color={c.primary}>Add “{finder.trim()}”</Txt>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {!loading && fq.length < 2 && step === 'type' ? (
        <>
          <Txt side="shop" weight="800" size={18} style={{ marginBottom: 4 }}>What do you sell?</Txt>
          <Txt side="shop" muted size={13} style={{ marginBottom: 12 }}>Choose your kind of business to see common products you can list in a few taps.</Txt>
          <View style={{ gap: 8 }}>
            {types.map((t) => (
              <Card side="shop" key={t.id} onPress={() => chooseType(t)}>
                <Txt side="shop" weight="700">{t.label}</Txt>
                <Txt side="shop" muted size={13}>{t.blurb}</Txt>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      {!loading && fq.length < 2 && step === 'items' && type ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <Txt side="shop" weight="800" size={18} style={{ flex: 1 }}>{type.label}</Txt>
            <Button side="shop" small kind="ghost" title="Change" onPress={() => setStep('type')} />
          </Row>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginBottom: 10 }}>
            {type.groups.map((g) => <Chip side="shop" key={g.id} label={g.label} active={group?.id === g.id} onPress={() => setGroupId(g.id)} />)}
          </View>
          {group ? <Card side="shop">{group.items.map((i) => itemRow(group.label, i))}</Card> : null}
          <View style={{ height: 12 }} />
        </>
      ) : null}

      {step === 'details' ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <Txt side="shop" muted size={13} style={{ flex: 1 }}>Set a price and a photo for each. Only complete ones are listed.</Txt>
            <Button side="shop" small kind="ghost" title="Back" onPress={() => setStep(type ? 'items' : 'type')} />
          </Row>
          {!picked.length ? <Empty title="Nothing picked" /> : null}
          <View style={{ gap: 10 }}>
            {picked.map((p) => (
              <Card side="shop" key={p.key}>
                <Row gap={12} style={{ alignItems: 'flex-start' }}>
                  <Pressable onPress={() => photo(p, false)} style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    {p.imageUrl ? <Img uri={p.imageUrl} style={{ width: 72, height: 72 }} /> : busy === p.key ? <Loading side="shop" /> : <ImagePlus color={c.muted} size={24} />}
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Field side="shop" label="Name" value={p.name} onChangeText={(v) => update(p.key, { name: v })} />
                    <Field
                      side="shop"
                      label="Price (₦)"
                      value={p.price}
                      onChangeText={(v) => update(p.key, { price: v.replace(/[^\d.]/g, ''), priceFrom: 'own' })}
                      keyboardType="decimal-pad"
                      hint={p.priceFrom === 'suggested' ? 'Suggested price. Change it to yours.' : undefined}
                    />
                  </View>
                </Row>
                <Row gap={8}>
                  <Button side="shop" small kind="ghost" title="Take photo" icon={<Camera color={c.text} size={14} />} disabled={!!busy} onPress={() => photo(p, true)} style={{ flex: 1 }} />
                  <Button side="shop" small kind="ghost" title="Remove" icon={<X color={c.text} size={14} />} onPress={() => setPicked((prev) => prev.filter((x) => x.key !== p.key))} style={{ flex: 1 }} />
                </Row>
              </Card>
            ))}
          </View>
          <View style={{ height: 12 }} />
        </>
      ) : null}
    </Screen>
  );
}
