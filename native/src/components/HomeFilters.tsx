import * as Location from 'expo-location';
import { Check, ChevronDown, LocateFixed, MapPin, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { api } from '@/lib/api';
import { currentPosition, getSavedAddress } from '@/lib/my-location';
import { useColors } from '@/lib/side';
import { font, radius, type Side } from '@/lib/theme';
import { TourTarget } from './Spotlight';
import { Button, Row, Sheet, Txt, tap } from './ui';

/**
 * The home search: a box you type into, with a filter button inside it that opens the filters in a
 * bottom sheet (the same layout as the website on phones).
 */
export function HomeSearch({ value, onChange, placeholder, side, activeCount, onFilters }: { value: string; onChange: (v: string) => void; placeholder: string; side: Side; activeCount: number; onFilters: () => void }) {
  const c = useColors(side);
  return (
    <View style={{ height: 52, borderRadius: 16, backgroundColor: side === 'shop' ? '#ffffff' : c.card, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, gap: 10 }}>
      <Search size={20} color={c.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        returnKeyType="search"
        accessibilityLabel={placeholder}
        style={{ flex: 1, height: 50, color: c.text, fontSize: 15, ...font('500') }}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => onChange('')}>
          <X size={18} color={c.muted} />
        </Pressable>
      ) : null}
      <TourTarget id="filters">
      <Pressable accessibilityRole="button" accessibilityLabel={activeCount ? `Filters, ${activeCount} on` : 'Filters'} onPress={() => { tap(); onFilters(); }} style={{ width: 48, height: 50, alignItems: 'center', justifyContent: 'center' }}>
        <SlidersHorizontal size={20} color={c.text} />
        {activeCount ? <View style={{ position: 'absolute', top: 12, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: c.danger }} /> : null}
      </Pressable>
      </TourTarget>
    </View>
  );
}

/** The filter sheet: fields, "Clear all" at the top and a "Show N items" button at the bottom. */
export function FilterSheet({ visible, onClose, side, onClear, resultLabel, children }: { visible: boolean; onClose: () => void; side: Side; onClear: () => void; resultLabel: string; children: ReactNode }) {
  const c = useColors(side);
  return (
    <Sheet
      side={side}
      visible={visible}
      onClose={onClose}
      title="Filters"
      header={
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onClear}>
          <Txt side={side} size={14} weight="600" color={c.muted}>Clear all</Txt>
        </Pressable>
      }
      footer={<Button side={side} title={resultLabel} onPress={onClose} />}
    >
      <View style={{ gap: 18, paddingBottom: 8 }}>{children}</View>
    </Sheet>
  );
}

export function FilterField({ icon, title, side, children }: { icon: ReactNode; title: string; side: Side; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Row gap={8}>
        {icon}
        <Txt side={side} size={15} weight="700">{title}</Txt>
      </Row>
      {children}
    </View>
  );
}

/** A dropdown: shows the choice, opens a list of options under it. */
export function Picker<T extends string>({ value, options, onChange, side }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; side: Side }) {
  const c = useColors(side);
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? options[0]?.label ?? '';
  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: side === 'shop' ? '#ffffff' : c.card, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)} style={{ height: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Txt side={side} size={15} numberOfLines={1} style={{ flex: 1 }}>{current}</Txt>
        <ChevronDown size={18} color={c.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open ? (
        <View style={{ borderTopWidth: 1, borderColor: c.border, maxHeight: 260 }}>
          {options.map((o) => {
            const on = o.value === value;
            return (
              <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { onChange(o.value); setOpen(false); }} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: pressed ? c.soft : 'transparent' })}>
                <Txt side={side} size={14} weight={on ? '700' : '500'} numberOfLines={1} style={{ flex: 1 }}>{o.label}</Txt>
                {on ? <Check size={16} color={c.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Where the shopper wants to look: everywhere, an area, near them, or near an address they type. */
export type Place =
  | { kind: 'all' }
  | { kind: 'area'; area: string }
  | { kind: 'point'; latitude: number; longitude: number; address: string; mine?: boolean };

export const ALL_PLACES: Place = { kind: 'all' };

export function placeLabel(p: Place) {
  return p.kind === 'all' ? 'All locations' : p.kind === 'area' ? p.area : p.mine ? 'Near me' : p.address;
}

/** The "City or area" filter: near me, an address (with suggestions) or one of the areas shops are in. */
export function LocationPicker({ value, areas, onChange, side }: { value: Place; areas: string[]; onChange: (p: Place) => void; side: Side }) {
  const c = useColors(side);
  const [open, setOpen] = useState(false);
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

  const pick = (p: Place) => {
    onChange(p);
    setOpen(false);
    setQ('');
    setNote(null);
  };

  const nearMe = async () => {
    setBusy(true);
    setNote(null);
    try {
      // The address the app already found from the phone's location, if any; otherwise ask the phone now.
      const saved = await getSavedAddress();
      if (saved?.source === 'auto' && saved.latitude != null && saved.longitude != null) return pick({ kind: 'point', latitude: saved.latitude, longitude: saved.longitude, address: saved.address, mine: true });
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setNote('Allow location access in your phone settings to see shops near you.');
      const pos = await currentPosition();
      if (!pos) return setNote('Could not get your location. Turn on Location on your phone, or type your address instead.');
      pick({ kind: 'point', latitude: pos.latitude, longitude: pos.longitude, address: 'Your location', mine: true });
    } catch {
      setNote('Could not get your location. Try typing your address instead.');
    } finally {
      setBusy(false);
    }
  };

  const chooseAddress = async (f: { address: string; placeId?: string }) => {
    setBusy(true);
    setNote(null);
    try {
      const d = f.placeId
        ? await api<{ address: string; latitude: number; longitude: number }>(`/api/geocode/place?id=${encodeURIComponent(f.placeId)}&session=${session.current}`)
        : await api<{ latitude: number; longitude: number }>(`/api/geocode/forward?address=${encodeURIComponent(f.address)}`).then((r) => ({ ...r, address: f.address }));
      if (d?.latitude == null) return setNote('Could not find that address on the map.');
      pick({ kind: 'point', latitude: d.latitude, longitude: d.longitude, address: d.address || f.address });
    } catch {
      setNote('Could not find that address on the map.');
    } finally {
      setBusy(false);
    }
  };

  const row = (label: string, on: boolean, onPress: () => void, icon?: ReactNode) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: pressed ? c.soft : 'transparent' })}>
      {icon}
      <Txt side={side} size={14} weight={on ? '700' : '500'} numberOfLines={2} style={{ flex: 1 }}>{label}</Txt>
      {on ? <Check size={16} color={c.primary} /> : null}
    </Pressable>
  );

  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: side === 'shop' ? '#ffffff' : c.card, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)} style={{ height: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Search size={16} color={c.muted} />
        <Txt side={side} size={15} numberOfLines={1} style={{ flex: 1 }}>{placeLabel(value)}</Txt>
        {busy ? <ActivityIndicator size="small" color={c.primary} /> : <ChevronDown size={18} color={c.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />}
      </Pressable>
      {open ? (
        <View style={{ borderTopWidth: 1, borderColor: c.border }}>
          <View style={{ paddingHorizontal: 10, paddingTop: 10 }}>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Type an address or street"
              placeholderTextColor={c.muted}
              style={{ height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, color: c.text, fontSize: 14, ...font('500') }}
            />
          </View>
          {found.map((f) => row(f.address, false, () => void chooseAddress(f), <MapPin size={15} color={c.muted} />))}
          {!q ? (
            <>
              {row('All locations', value.kind === 'all', () => pick(ALL_PLACES))}
              {row('Near me', value.kind === 'point' && !!value.mine, () => void nearMe(), <LocateFixed size={15} color={c.primary} />)}
              {areas.map((a) => row(a, value.kind === 'area' && value.area === a, () => pick({ kind: 'area', area: a })))}
            </>
          ) : null}
          {note ? <Txt side={side} size={12} color={c.danger} style={{ paddingHorizontal: 14, paddingBottom: 10 }}>{note}</Txt> : null}
        </View>
      ) : null}
    </View>
  );
}
