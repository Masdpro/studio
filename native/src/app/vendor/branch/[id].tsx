import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ImagePlus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { ShopPinField, type Pin } from '@/components/ShopPinField';
import { Button, Chip, Field, Img, Loading, Screen, Txt } from '@/components/ui';
import { api, uploadImage } from '@/lib/api';
import { rules } from '@/lib/field-rules';
import { pickPhoto } from '@/lib/pick';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';
import { useFieldChecks } from '@/lib/use-field-checks';
import type { BranchesData } from '../branches';

const BRANCH_RULES = {
  name: rules.businessName,
  streetAddress: rules.streetAddress,
  city: rules.place,
  locationTag: rules.optional(rules.place),
  phone: rules.optional(rules.phone),
  operatingHours: rules.maxLength(120, 'the opening hours'),
};
type Checked = keyof typeof BRANCH_RULES;
const STATUSES = ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] as const;
const EMPTY = { name: '', streetAddress: '', city: '', country: 'Nigeria', locationTag: '', marketId: '', phone: '', operatingHours: '', status: 'Open', imageUrl: '' };

/** Add or edit one branch: name, address, its pin on the map, phone, hours, market and status. */
export default function EditBranch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const c = useColors('shop');
  const qc = useQueryClient();
  const q = useGet<BranchesData>(['vendor-branches'], '/api/vendor/branches');
  const branch = q.data?.branches.find((b) => b.id === id);
  const [f, setF] = useState<Record<keyof typeof EMPTY, string>>(EMPTY);
  const [pin, setPin] = useState<Pin | null>(null);
  const [busy, setBusy] = useState<'photo' | 'save' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const checks = useFieldChecks<Checked>(BRANCH_RULES);

  useEffect(() => {
    if (!branch) return;
    setF({
      name: branch.name, streetAddress: branch.streetAddress, city: branch.city, country: branch.country || 'Nigeria', locationTag: branch.locationTag ?? '',
      marketId: branch.marketId ?? '', phone: branch.phone ?? '', operatingHours: branch.operatingHours ?? '', status: branch.status ?? 'Open', imageUrl: branch.imageUrl ?? '',
    });
    setPin(branch.latitude != null && branch.longitude != null ? { lat: branch.latitude, lng: branch.longitude } : null);
  }, [branch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof typeof EMPTY) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const field = (k: Checked) => ({
    value: f[k],
    onChangeText: (v: string) => {
      set(k)(v);
      checks.changed(k, v);
    },
    onBlur: () => checks.blur(k, f[k]),
    error: checks.error(k),
  });

  const photo = async () => {
    const uri = await pickPhoto({});
    if (!uri) return;
    setBusy('photo');
    try {
      const { url } = await uploadImage('/api/vendor/upload', uri);
      set('imageUrl')(url);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setErr(null);
    if (!checks.validateAll(f)) return setErr('Some entries need fixing. Check the messages above.');
    if (!pin) return setErr('Drop this branch’s pin on the map so buyers near it see it first.');
    setBusy('save');
    try {
      const body = { ...f, latitude: pin.lat, longitude: pin.lng };
      if (isNew) await api('/api/vendor/branches', { body });
      else await api(`/api/vendor/branches/${id}`, { method: 'PATCH', body });
      await Promise.all([qc.invalidateQueries({ queryKey: ['vendor-branches'] }), qc.invalidateQueries({ queryKey: ['catalog'] })]);
      router.back();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };

  if (q.isLoading) return <Screen side="shop" edges={[]}><Loading side="shop" /></Screen>;
  const markets = q.data?.markets ?? [];
  const tags = (q.data?.tags ?? []).filter((t) => t.toLowerCase() !== f.locationTag.toLowerCase()).slice(0, 12);
  return (
    <Screen side="shop" edges={[]} footer={<Button side="shop" title={isNew ? 'Add branch' : 'Save branch'} onPress={save} loading={busy === 'save'} disabled={busy === 'photo'} />}>
      <Stack.Screen options={{ title: isNew ? 'New branch' : 'Edit branch' }} />
      <Pressable onPress={photo} style={{ height: 130, borderRadius: radius.lg, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: 6 }}>
        {f.imageUrl ? <Img uri={f.imageUrl} style={{ width: '100%', height: 130 }} radius={0} /> : <ImagePlus color={c.muted} size={30} />}
      </Pressable>
      <Txt side="shop" muted size={12} style={{ marginBottom: 14 }}>{busy === 'photo' ? 'Uploading…' : 'Branch photo (optional). Tap to choose.'}</Txt>
      <Field side="shop" label="Branch name" {...field('name')} placeholder="e.g. Wuse 2 branch" />
      <Field side="shop" label="Street address" {...field('streetAddress')} />
      <Field side="shop" label="City" {...field('city')} />
      <Field side="shop" label="Area (used by the city/area filter)" {...field('locationTag')} placeholder="e.g. Abuja" />
      {tags.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: -6, marginBottom: 14 }}>
          {tags.map((t) => <Chip side="shop" key={t} label={t} onPress={() => { set('locationTag')(t); checks.changed('locationTag', t); }} />)}
        </ScrollView>
      ) : null}
      {markets.length ? (
        <>
          <Txt side="shop" size={13} weight="600" style={{ marginBottom: 6 }}>Local market (optional)</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            <Chip side="shop" label="Not in a market" active={!f.marketId} onPress={() => set('marketId')('')} />
            {markets.map((m) => <Chip side="shop" key={m.id} label={m.name} active={f.marketId === m.id} onPress={() => set('marketId')(m.id)} />)}
          </ScrollView>
        </>
      ) : null}
      <ShopPinField value={pin} onChange={setPin} address={[f.streetAddress, f.city].filter(Boolean).join(', ')} onUseAddress={(a) => setF((s) => ({ ...s, streetAddress: a.streetAddress, city: a.city || s.city }))} />
      <Field side="shop" label="Branch phone" {...field('phone')} keyboardType="phone-pad" placeholder="08012345678" />
      <Field side="shop" label="Opening hours" {...field('operatingHours')} placeholder="e.g. 9am to 7pm, Mon to Sat" />
      <Txt side="shop" size={13} weight="600" style={{ marginBottom: 6 }}>Status</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        {STATUSES.map((s) => <Chip side="shop" key={s} label={s} active={f.status === s} onPress={() => set('status')(s)} />)}
      </ScrollView>
      {err ? <Txt side="shop" color={c.danger}>{err}</Txt> : null}
    </Screen>
  );
}
