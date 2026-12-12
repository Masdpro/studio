import * as Location from 'expo-location';
import { router, Stack } from 'expo-router';
import { LocateFixed, MapPin } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { currentPosition, saveAddress } from '@/lib/my-location';
import { useColors } from '@/lib/side';
import { font, radius } from '@/lib/theme';

/**
 * Set the delivery location (from Home's Get started checklist): where the customer is, so Home shows shops near them and delivery is priced
 * for their address. Use the phone's location or type an address; "Not now" skips it.
 */
export default function Setup() {
  const c = useColors('shop');
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ address: string; placeId?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const session = useRef(Math.random().toString(36).slice(2));

  useEffect(() => {
    if (q.trim().length < 3) return setFound([]);
    let off = false;
    const t = setTimeout(() => {
      api<{ suggestions: { address: string; placeId?: string }[] }>(`/api/geocode/search?q=${encodeURIComponent(q.trim())}&session=${session.current}`)
        .then((d) => { if (!off) setFound(d.suggestions ?? []); })
        .catch(() => { if (!off) setFound([]); });
    }, 300);
    return () => { off = true; clearTimeout(t); };
  }, [q]);

  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const useMine = async () => {
    setBusy(true);
    setNote(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setNote('Location is off for Closebuy. Type your address below instead, or allow location in your phone settings.');
      const pos = await currentPosition();
      if (!pos) return setNote('Could not find you right now. Type your address below instead.');
      const r = await api<{ address?: string }>(`/api/geocode/reverse?lat=${pos.latitude}&lon=${pos.longitude}`).catch(() => null);
      await saveAddress({ address: r?.address || 'Your location', latitude: pos.latitude, longitude: pos.longitude, source: 'auto' });
      done();
    } finally {
      setBusy(false);
    }
  };

  const pick = async (f: { address: string; placeId?: string }) => {
    setBusy(true);
    setNote(null);
    try {
      const d = f.placeId
        ? await api<{ address: string; latitude: number; longitude: number }>(`/api/geocode/place?id=${encodeURIComponent(f.placeId)}&session=${session.current}`)
        : await api<{ latitude: number; longitude: number }>(`/api/geocode/forward?address=${encodeURIComponent(f.address)}`).then((r) => ({ ...r, address: f.address }));
      if (d?.latitude == null) return setNote('Could not find that address on the map. Try another one.');
      await saveAddress({ address: d.address || f.address, latitude: d.latitude, longitude: d.longitude, source: 'manual' });
      done();
    } catch {
      setNote('Could not find that address on the map. Try another one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 20, paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Txt size={28} weight="800" style={{ letterSpacing: -0.6, marginTop: 6 }}>Where should we deliver?</Txt>
      <Txt muted style={{ marginTop: 8, lineHeight: 21 }}>We’ll show shops and pros close to you first, and price delivery for your address. You can change it any time.</Txt>

      <Button title={busy ? 'Finding you…' : 'Use my current location'} icon={<LocateFixed color={c.onPrimary} size={18} />} onPress={useMine} disabled={busy} style={{ marginTop: 24 }} />

      <Txt muted size={13} center style={{ marginVertical: 14 }}>or type your address</Txt>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="House number, street, area"
        placeholderTextColor={c.muted}
        accessibilityLabel="Your address"
        style={{ height: 50, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: '#ffffff', paddingHorizontal: 14, color: c.text, fontSize: 15, ...font('500') }}
      />
      {busy && q ? <ActivityIndicator color={c.primary} style={{ marginTop: 10 }} /> : null}
      <View style={{ marginTop: 6 }}>
        {found.map((f) => (
          <Pressable key={f.placeId ?? f.address} accessibilityRole="button" onPress={() => pick(f)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border, opacity: pressed ? 0.6 : 1 })}>
            <MapPin size={16} color={c.muted} />
            <Txt numberOfLines={2} style={{ flex: 1 }}>{f.address}</Txt>
          </Pressable>
        ))}
      </View>
      {note ? <Txt color={c.danger} size={13} style={{ marginTop: 10 }}>{note}</Txt> : null}

      <View style={{ flex: 1 }} />
      <Row style={{ justifyContent: 'center' }}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={done}>
          <Txt weight="700" muted>Not now</Txt>
        </Pressable>
      </Row>
    </View>
  );
}
