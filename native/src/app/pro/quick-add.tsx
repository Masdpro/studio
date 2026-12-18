import { useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Check, Plus, Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { Button, Card, Chip, Empty, ErrorNote, Field, Loading, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { tell } from '@/lib/confirm';
import { duration } from '@/lib/format';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { font, naira, radius } from '@/lib/theme';
import type { ProService } from '@/lib/types';

type Where = 'shop' | 'home' | 'either';
type Item = { name: string; description: string; price: number; priceFrom?: boolean; durationMin: number; location: Where };
type Group = { id: string; label: string; services: Item[] };
type Category = { id: string; label: string; groups: Group[] };
type Picked = { key: string; name: string; description: string; price: string; priceFrom: boolean; durationMin: number; location: Where };

const DURATIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const WHERE: { id: Where; label: string }[] = [
  { id: 'shop', label: 'My place' },
  { id: 'home', label: 'Customer’s place' },
  { id: 'either', label: 'Either' },
];

/**
 * Quick add for service businesses, like the shops' one: tick the services you offer from your category's
 * common list (or type your own), check the suggested price and time for each, and list them all at once.
 */
export default function QuickAddServices() {
  const c = useColors('book');
  const qc = useQueryClient();
  const catalog = useGet<{ category: string | null; categories: Category[] }>(['pro-catalog'], '/api/provider/catalog');
  const mine = useGet<{ services: ProService[] }>(['pro-services'], '/api/provider/services');
  const [catId, setCatId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [step, setStep] = useState<'pick' | 'details'>('pick');
  const [finder, setFinder] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const cats = catalog.data?.categories ?? [];
  const cat = cats.find((x) => x.id === catId) ?? cats[0] ?? null;
  const have = useMemo(() => new Set((mine.data?.services ?? []).map((s) => norm(s.name))), [mine.data]);
  const pickedKeys = useMemo(() => new Set(picked.map((p) => p.key)), [picked]);

  const toggle = (i: Item) => {
    const key = norm(i.name);
    setPicked((prev) =>
      prev.some((p) => p.key === key)
        ? prev.filter((p) => p.key !== key)
        : [...prev, { key, name: i.name, description: i.description, price: String(i.price), priceFrom: !!i.priceFrom, durationMin: i.durationMin, location: i.location }],
    );
  };
  const addCustom = (raw: string) => {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length < 2 || pickedKeys.has(norm(name))) return setFinder('');
    setPicked((prev) => [...prev, { key: norm(name), name, description: '', price: '', priceFrom: false, durationMin: 60, location: 'shop' }]);
    setFinder('');
  };
  const update = (key: string, patch: Partial<Picked>) => setPicked((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  // Search across every category.
  const fq = norm(finder);
  const hits = useMemo(() => {
    if (fq.length < 2) return [];
    const words = fq.split(' ');
    const out: Item[] = [];
    const seen = new Set<string>();
    for (const x of cats)
      for (const g of x.groups)
      for (const s of g.services) {
        const hay = `${s.name} ${g.label} ${x.label}`.toLowerCase();
        if (words.every((w) => hay.includes(w)) && !seen.has(norm(s.name))) {
          seen.add(norm(s.name));
          out.push(s);
        }
      }
    return out.slice(0, 20);
  }, [fq, cats]);
  const exactHit = hits.some((h) => norm(h.name) === fq);

  const complete = (p: Picked) => p.name.trim().length >= 2 && Number(p.price.replace(/,/g, '')) >= 100;
  const ready = picked.filter(complete);

  const save = async () => {
    if (!ready.length) return;
    setBusy(true);
    setErr(null);
    try {
      const d = await api<{ created: number; skipped: number; live: boolean }>('/api/provider/services/bulk', {
        body: { services: ready.map((p) => ({ name: p.name.trim(), description: p.description, price: Number(p.price.replace(/,/g, '')), priceFrom: p.priceFrom, durationMin: p.durationMin, location: p.location })) },
      });
      await qc.invalidateQueries({ queryKey: ['pro-services'] });
      tell(
        `${d.created} service${d.created === 1 ? '' : 's'} added`,
        [d.skipped ? `${d.skipped} you already had were skipped.` : '', d.live ? 'Customers can book them now. Add photos of your work to each one.' : 'They’re hidden from customers until you’re approved; you can show them after that. Meanwhile, add photos of your work to each one.'].filter(Boolean).join(' '),
      );
      router.replace('/pro/services');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tick = (on: boolean) => (
    <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: on ? 0 : 1.5, borderColor: c.border, backgroundColor: on ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Check color={c.onPrimary} size={15} /> : null}
    </View>
  );
  const row = (i: Item) => {
    const on = pickedKeys.has(norm(i.name));
    const already = have.has(norm(i.name));
    return (
      <Pressable key={i.name} disabled={already} onPress={() => toggle(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: already ? 0.5 : 1 }}>
        {tick(on)}
        <View style={{ flex: 1 }}>
          <Txt side="book" weight="600">{i.name}</Txt>
          <Txt side="book" size={12} muted>{already ? 'Already on your list' : `${i.priceFrom ? 'from ' : ''}${naira(i.price)} · ${duration(i.durationMin)}`}</Txt>
        </View>
      </Pressable>
    );
  };

  const footer =
    step === 'pick'
      ? picked.length ? <Button side="book" title={`Next: check prices (${picked.length})`} onPress={() => { setFinder(''); setStep('details'); }} /> : undefined
      : <Button side="book" title={ready.length ? `Add ${ready.length} service${ready.length === 1 ? '' : 's'}` : 'Add a price to each'} loading={busy} disabled={!ready.length} onPress={save} />;

  return (
    <Screen side="book" edges={[]} footer={footer}>
      <Stack.Screen options={{ title: 'Quick add services' }} />
      <ErrorNote error={err ? new Error(err) : catalog.error} onRetry={catalog.refetch} />
      {catalog.isLoading ? <Loading side="book" /> : null}

      {step === 'pick' && cat ? (
        <>
          <Txt side="book" weight="800" size={18}>What do you offer?</Txt>
          <Txt side="book" muted size={13} style={{ marginTop: 4, marginBottom: 12 }}>Tick your services. You’ll check the price and time for each next.</Txt>
          <Row gap={8} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: radius.md, paddingHorizontal: 12, marginBottom: 12 }}>
            <Search color={c.muted} size={16} />
            <TextInput
              value={finder}
              onChangeText={setFinder}
              onSubmitEditing={() => !exactHit && addCustom(finder)}
              returnKeyType="done"
              placeholder="Find a service, e.g. skin fade, braids, AC repair"
              placeholderTextColor={c.muted}
              style={{ flex: 1, paddingVertical: 11, color: c.text, ...font('500'), fontSize: 15 }}
            />
            {finder ? <Pressable accessibilityLabel="Clear search" onPress={() => setFinder('')}><X color={c.muted} size={16} /></Pressable> : null}
          </Row>
          {fq.length >= 2 ? (
            <Card side="book">
              {hits.map(row)}
              {!exactHit ? (
                <Pressable onPress={() => addCustom(finder)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
                  <Plus color={c.primary} size={18} />
                  <Txt side="book" weight="700" color={c.primary}>Add “{finder.trim()}”</Txt>
                </Pressable>
              ) : null}
            </Card>
          ) : (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginBottom: 10 }}>
                {cats.map((x) => <Chip side="book" key={x.id} label={x.label} active={cat.id === x.id} onPress={() => setCatId(x.id)} />)}
              </View>
              {cat.groups.map((g) => (
                <View key={g.id} style={{ marginBottom: 10 }}>
                  <Txt side="book" size={12} weight="800" muted style={{ marginBottom: 6, letterSpacing: 0.5 }}>{g.label.toUpperCase()}</Txt>
                  <Card side="book">{g.services.map(row)}</Card>
                </View>
              ))}
            </>
          )}
          <View style={{ height: 12 }} />
        </>
      ) : null}

      {step === 'details' ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <Txt side="book" muted size={13} style={{ flex: 1 }}>These are typical prices. Change them to yours.</Txt>
            <Button side="book" small kind="ghost" title="Back" onPress={() => setStep('pick')} />
          </Row>
          {!picked.length ? <Empty title="Nothing picked" /> : null}
          <View style={{ gap: 10 }}>
            {picked.map((p) => (
              <Card side="book" key={p.key}>
                <Field side="book" label="Service" value={p.name} onChangeText={(v) => update(p.key, { name: v })} />
                <Field side="book" label="Price (₦)" value={p.price} keyboardType="decimal-pad" onChangeText={(v) => update(p.key, { price: v.replace(/[^\d.]/g, '') })} />
                <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                  <Txt side="book" size={14} style={{ flex: 1 }}>Show as “from” this price</Txt>
                  <Switch value={p.priceFrom} onValueChange={(v) => update(p.key, { priceFrom: v })} />
                </Row>
                <Txt side="book" size={13} weight="700" muted style={{ marginBottom: 6 }}>How long it takes</Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginBottom: 10 }}>
                  {DURATIONS.map((d) => <Chip side="book" key={d} label={duration(d)} active={p.durationMin === d} onPress={() => update(p.key, { durationMin: d })} />)}
                </View>
                <Txt side="book" size={13} weight="700" muted style={{ marginBottom: 6 }}>Where</Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginBottom: 6 }}>
                  {WHERE.map((w) => <Chip side="book" key={w.id} label={w.label} active={p.location === w.id} onPress={() => update(p.key, { location: w.id })} />)}
                </View>
                <Button side="book" small kind="ghost" title="Remove" icon={<X color={c.text} size={14} />} onPress={() => setPicked((prev) => prev.filter((x) => x.key !== p.key))} />
              </Card>
            ))}
          </View>
          <View style={{ height: 12 }} />
        </>
      ) : null}
    </Screen>
  );
}
