import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { Bell, CalendarDays, ChevronDown, Clock, MapPin, ShoppingBag, Sparkles, Store as StoreIcon, UserRound } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCard, ServiceCard, StoreCard, useGridWidth, useQuickAdd } from '@/components/cards';
import { ALL_PLACES, FilterField, FilterSheet, HomeSearch, LocationPicker, Picker, type Place } from '@/components/HomeFilters';
import { GettingStarted } from '@/components/GettingStarted';
import { useQuickTour } from '@/components/QuickTour';
import { SpotlightTour, TourTarget, type TourStep } from '@/components/Spotlight';
import { Empty, ErrorNote, Row, Txt, tap } from '@/components/ui';
import { FadeIn, ProductGridSkeleton, ServiceListSkeleton } from '@/components/motion';
import { noteScroll } from '@/lib/scroll-activity';
import { BOOKING_STATUS, when } from '@/lib/format';
import { useCatalog, useGet } from '@/lib/query';
import { distanceKm, useProviderDistances, useShopDistances } from '@/lib/distance';
import { categoryLabel, initials } from '@/lib/service-categories';
import { useSession } from '@/lib/session';
import { useAutoLocation } from '@/lib/my-location';
import { useSide } from '@/lib/side';
import { font, radius, TAB_BAR_SPACE } from '@/lib/theme';
import type { Branch, Product, PublicProvider, PublicService } from '@/lib/types';
import { vendorMatchesQuery, vendorsInLocation } from '@/lib/vendor-search';

const PAD = 20;
const ALL = 'All';

/** Logo, the Shop / Book switch beside it and the notification bell (as on the website on phones). */
function Header() {
  const { c, side, setSide } = useSide();
  const { user } = useSession();
  const insets = useSafeAreaInsets();
  const notes = useGet<{ notifications: { read: boolean }[] }>(['notifications'], user ? '/api/notifications' : null);
  const unread = notes.data?.notifications.filter((n) => !n.read).length ?? 0;
  const pill = (v: 'shop' | 'book', label: string) => {
    const on = side === v;
    return (
      <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { if (!on) { tap(); setSide(v); } }} style={{ height: 24, minWidth: 50, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (c.dark ? c.onInk : c.primary) : 'transparent' }}>
        <Txt size={11} weight="600" color={on ? (c.dark ? c.ink : c.onPrimary) : c.muted}>{label}</Txt>
      </Pressable>
    );
  };
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: PAD, paddingBottom: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={6}>
          <Image source={require('../../../assets/logo-mark.png')} style={{ width: 30, height: 39 }} contentFit="contain" accessibilityLabel="Closebuy" />
          <TourTarget id="side-switch">
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 2, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.soft }}>
              {pill('shop', 'Shop')}
              {pill('book', 'Book')}
            </View>
          </TourTarget>
        </Row>
        <TourTarget id="bell">
        <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'} hitSlop={10} onPress={() => router.push(user ? '/notifications' : '/sign-in')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Bell color={c.text} size={21} />
          {unread ? <View style={{ position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: c.danger }} /> : null}
        </Pressable>
        </TourTarget>
      </Row>
    </View>
  );
}

/** A section title with an icon, like the website's ("Explore Local Items"). */
function Title({ icon, title, right, onPress, open }: { icon: React.ReactNode; title: string; right?: React.ReactNode; onPress?: () => void; open?: boolean }) {
  const { c } = useSide();
  return (
    <Row style={{ justifyContent: 'space-between', paddingHorizontal: PAD, marginBottom: 14 }}>
      <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityState={onPress ? { expanded: open } : undefined} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {icon}
        <Txt size={21} weight="800" numberOfLines={1} style={{ letterSpacing: -0.4, flexShrink: 1 }}>{title}</Txt>
        {onPress ? <ChevronDown size={18} color={c.muted} style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }} /> : null}
      </Pressable>
      {right}
    </Row>
  );
}

/** Areas shops and branches trade in, for the location filter. */
function areasOf(vendors: { locationTag?: string }[], branches: Branch[]) {
  return Array.from(new Set([...vendors.map((v) => v.locationTag), ...branches.map((b) => b.locationTag)].filter((x): x is string => !!x))).sort();
}

function ShopHome() {
  const { c } = useSide();
  const { data, isLoading, error, refetch, isRefetching } = useCatalog();
  const w = useGridWidth();
  const quick = useQuickAdd();
  const [search, setSearch] = useState('');
  const [place, setPlace] = useState<Place>(ALL_PLACES);
  const [vendorId, setVendorId] = useState(ALL);
  const [filters, setFilters] = useState(false);
  const [shown, setShown] = useState(24);
  const vendors = data?.vendors ?? [];
  const branches = data?.branches ?? [];
  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors]);
  const branchesByVendor = useMemo(() => {
    const m = new Map<string, Branch[]>();
    for (const b of branches) m.set(b.vendorId, [...(m.get(b.vendorId) ?? []), b]);
    return m;
  }, [branches]);
  const areas = useMemo(() => areasOf(vendors, branches), [vendors, branches]);
  // How far each shop is from the shopper's delivery address (for "x km away" and the Nearby tag).
  const distances = useShopDistances();
  // Which shops the location filter lets through, and how far each is from the chosen place.
  const nearby = useMemo(() => {
    const f = place.kind === 'all'
      ? { value: 'all', all: 'all', current: 'here', coords: null }
      : place.kind === 'area'
        ? { value: place.area, all: 'all', current: 'here', coords: null }
        : { value: 'here', all: 'all', current: 'here', coords: { latitude: place.latitude, longitude: place.longitude }, address: place.address };
    return vendorsInLocation(vendors, branchesByVendor, f);
  }, [vendors, branchesByVendor, place]);
  const words = useMemo(() => search.toLowerCase().split(/\s+/).filter(Boolean), [search]);
  const vendorText = (id: string, q: string) => {
    const v = vendorById.get(id);
    return !!v && vendorMatchesQuery(v, branchesByVendor.get(id) ?? [], q);
  };
  const products = useMemo(() => {
    const list = (data?.products ?? []).filter((p) => {
      if (vendorId !== ALL && p.vendorId !== vendorId) return false;
      if (nearby.ids && !nearby.ids.has(p.vendorId)) return false;
      if (!words.length) return true;
      return words.every((q) => `${p.name} ${p.description} ${p.category ?? ''}`.toLowerCase().includes(q) || vendorText(p.vendorId, q));
    });
    // Near a place: closest shops first (shops without a pin go last).
    return nearby.radiusKm !== null ? list.sort((a, b) => (nearby.km.get(a.vendorId) ?? Infinity) - (nearby.km.get(b.vendorId) ?? Infinity)) : list;
  }, [data, vendorId, nearby, words]); // eslint-disable-line react-hooks/exhaustive-deps
  // Shops whose name or address matches the search.
  const stores = useMemo(() => (search.trim() ? vendors.filter((v) => (!nearby.ids || nearby.ids.has(v.id)) && vendorMatchesQuery(v, branchesByVendor.get(v.id) ?? [], search)) : []), [search, vendors, branchesByVendor, nearby]);
  const kmFor = (vendorIdOf: string) => (place.kind === 'point' ? nearby.km.get(vendorIdOf) : distances.get(vendorIdOf));
  const rows = useMemo(() => {
    const out: Product[][] = [];
    const items = products.slice(0, shown);
    for (let i = 0; i < items.length; i += 2) out.push(items.slice(i, i + 2));
    return out;
  }, [products, shown]);
  const active = (place.kind !== 'all' ? 1 : 0) + (vendorId !== ALL ? 1 : 0);
  const vendorOptions = useMemo(
    () => [{ value: ALL, label: 'All vendors' }, ...vendors.filter((v) => !nearby.ids || nearby.ids.has(v.id)).map((v) => ({ value: v.id, label: v.businessName })).sort((a, b) => a.label.localeCompare(b.label))],
    [vendors, nearby],
  );

  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={(r) => r[0].id}
        onEndReached={() => setShown((n) => (n < products.length ? n + 24 : n))}
        onEndReachedThreshold={1.5}
        onScroll={noteScroll}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={c.primary} colors={[c.primary]} />}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}
        ListHeaderComponent={
          <View>
            <Header />
            <View style={{ paddingHorizontal: PAD, paddingTop: 10, paddingBottom: 22 }}>
              <TourTarget id="search">
              <HomeSearch side="shop" value={search} onChange={setSearch} placeholder="Search items or shops…" activeCount={active} onFilters={() => setFilters(true)} />
              </TourTarget>
              {!search ? <GettingStarted /> : null}
              {error ? <View style={{ marginTop: 14 }}><ErrorNote error={error} onRetry={refetch} /></View> : null}
            </View>
            {stores.length ? (
              <View style={{ marginBottom: 26 }}>
                <Title icon={<StoreIcon size={22} color={c.primary} />} title={`Stores (${stores.length})`} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD }}>
                  {stores.map((v) => <StoreCard key={v.id} v={v} km={kmFor(v.id)} />)}
                </ScrollView>
              </View>
            ) : null}
            <Title icon={<ShoppingBag size={22} color={c.primary} />} title="Explore Local Items" />
            {isLoading ? <ProductGridSkeleton width={w} pad={PAD} /> : null}
            {!isLoading && !products.length ? <Empty title="No items found" body="Try adjusting your search or filters." /> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <Row gap={12} style={{ paddingHorizontal: PAD, marginBottom: 12, alignItems: 'stretch' }}>
            {item.map((p, n) => (
              <FadeIn key={p.id} delay={Math.min(index, 4) * 70 + n * 40}>
                <ProductCard tour={index === 0 && n === 0} p={p} vendor={vendorById.get(p.vendorId)} width={w} km={kmFor(p.vendorId)} onAdd={quick.add} added={quick.added === p.id} />
              </FadeIn>
            ))}
          </Row>
        )}
      />
      <FilterSheet
        side="shop"
        visible={filters}
        onClose={() => setFilters(false)}
        onClear={() => { setPlace(ALL_PLACES); setVendorId(ALL); }}
        resultLabel={`Show ${products.length} item${products.length === 1 ? '' : 's'}`}
      >
        <FilterField side="shop" icon={<MapPin size={16} color={c.primary} />} title="City or area">
          <LocationPicker side="shop" value={place} areas={areas} onChange={(p) => { setPlace(p); setVendorId(ALL); }} />
          {place.kind === 'point' && nearby.radiusKm !== null ? <Txt size={12} muted>Showing shops within {nearby.radiusKm} km, nearest first.</Txt> : null}
        </FilterField>
        <FilterField side="shop" icon={<StoreIcon size={16} color={c.primary} />} title="Vendor">
          <Picker side="shop" value={vendorId} options={vendorOptions} onChange={setVendorId} />
        </FilterField>
      </FilterSheet>
    </>
  );
}

type BookingView = { id: string; serviceName: string; providerName: string; startsAt: string; status: string };

/** The silver card showing the customer's next booking. */
function NextBooking() {
  const { c } = useSide();
  const { user } = useSession();
  const q = useGet<{ bookings: BookingView[] }>(['bookings'], user ? '/api/bookings' : null);
  const next = (q.data?.bookings ?? []).filter((b) => ['Requested', 'Confirmed'].includes(b.status)).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))[0];
  if (!next) return null;
  const s = BOOKING_STATUS[next.status]?.label ?? next.status;
  const [date, time] = when(next.startsAt).split(/,\s*/);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/booking/${next.id}`)} style={({ pressed }) => ({ borderRadius: radius.xl, backgroundColor: c.ink, padding: 18, gap: 14, opacity: pressed ? 0.92 : 1 })}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt size={11} weight="800" color={c.onInk} style={{ letterSpacing: 0.8 }}>NEXT APPOINTMENT</Txt>
        <View style={{ backgroundColor: c.onInk, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Txt size={11} weight="700" color={c.ink}>{s}</Txt>
        </View>
      </Row>
      <Row gap={12}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Txt size={16} weight="800" color={c.primary}>{initials(next.providerName)}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt size={16} weight="800" color={c.onInk} numberOfLines={1}>{next.serviceName}</Txt>
          <Txt size={12} weight="600" color={c.onInk} numberOfLines={1}>{next.providerName}</Txt>
        </View>
      </Row>
      <Row gap={8}>
        <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: 'rgba(11,13,19,0.08)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <CalendarDays size={15} color={c.onInk} />
          <Txt size={13} weight="700" color={c.onInk}>{date}</Txt>
        </View>
        {time ? (
          <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: 'rgba(11,13,19,0.08)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Clock size={15} color={c.onInk} />
            <Txt size={13} weight="700" color={c.onInk}>{time}</Txt>
          </View>
        ) : null}
      </Row>
    </Pressable>
  );
}


type Listing = { p: PublicProvider; s: PublicService };

function BookHome() {
  const { data, isLoading, error, refetch, isRefetching } = useCatalog();
  const { c } = useSide();
  const km = useProviderDistances();
  const [search, setSearch] = useState('');
  const [place, setPlace] = useState<Place>(ALL_PLACES);
  const [pro, setPro] = useState(ALL);
  const [filters, setFilters] = useState(false);
  const all = data?.providers ?? [];
  const areas = useMemo(() => Array.from(new Set(all.map((p) => p.area).filter(Boolean))).sort(), [all]);
  const words = useMemo(() => search.toLowerCase().split(/\s+/).filter(Boolean), [search]);
  // Distance from the chosen place (or from the customer's address), nearest first.
  const kmOf = (p: PublicProvider) =>
    place.kind === 'point' ? (p.near ? distanceKm({ lat: place.latitude, lng: place.longitude }, p.near) : undefined) : km.get(p.id);
  const providers = useMemo(
    () =>
      all
        .filter((p) => {
          if (place.kind === 'area' && p.area !== place.area) return false;
          if (place.kind === 'point') {
            const d = p.near ? distanceKm({ lat: place.latitude, lng: place.longitude }, p.near) : null;
            if (d === null || d > 20) return false;
          }
          if (pro !== ALL && p.slug !== pro) return false;
          if (!words.length) return true;
          const hay = [p.businessName, p.tagline, p.area, categoryLabel(p.category), ...p.services.map((s) => s.name)].join(' ').toLowerCase();
          return words.every((w) => hay.includes(w));
        })
        .sort((a, b) => (kmOf(a) ?? Infinity) - (kmOf(b) ?? Infinity)),
    [all, place, pro, words, km], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const listings: Listing[] = useMemo(
    () => providers.flatMap((p) => p.services.filter((s) => !words.length || words.every((w) => [s.name, s.description, p.businessName, p.tagline, p.area, categoryLabel(p.category)].join(' ').toLowerCase().includes(w))).map((s) => ({ p, s }))),
    [providers, words],
  );
  const active = (place.kind !== 'all' ? 1 : 0) + (pro !== ALL ? 1 : 0);
  const proOptions = useMemo(() => [{ value: ALL, label: 'All professionals' }, ...all.filter((p) => place.kind !== 'area' || p.area === place.area).map((p) => ({ value: p.slug, label: p.businessName }))], [all, place]);
  return (
    <>
      <FlatList
        data={listings}
        keyExtractor={(l) => l.s.id}
        style={{ backgroundColor: c.bg }}
        onScroll={noteScroll}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={c.primary} colors={[c.primary]} />}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}
        ListHeaderComponent={
          <View>
            <Header />
            <View style={{ paddingHorizontal: PAD, paddingTop: 10, paddingBottom: 22, gap: 16 }}>
              <HomeSearch side="book" value={search} onChange={setSearch} placeholder="Search services…" activeCount={active} onFilters={() => setFilters(true)} />
              {error ? <ErrorNote error={error} onRetry={refetch} /> : null}
              <NextBooking />
            </View>
            <Title icon={<Sparkles size={22} color={c.primary} />} title="Explore Local Services" />
            {isLoading ? <ServiceListSkeleton pad={PAD} /> : null}
            {!isLoading && !listings.length ? <Empty title="No services found" body="Try adjusting your search or filters to see more results." /> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <FadeIn delay={Math.min(index, 4) * 70} style={{ paddingHorizontal: PAD, marginBottom: 16 }}>
            <ServiceCard p={item.p} s={item.s} km={kmOf(item.p)} />
          </FadeIn>
        )}
      />
      <FilterSheet
        side="book"
        visible={filters}
        onClose={() => setFilters(false)}
        onClear={() => { setPlace(ALL_PLACES); setPro(ALL); }}
        resultLabel={`Show ${listings.length} service${listings.length === 1 ? '' : 's'}`}
      >
        <FilterField side="book" icon={<MapPin size={16} color={c.primary} />} title="City or area">
          <LocationPicker side="book" value={place} areas={areas} onChange={(p) => { setPlace(p); setPro(ALL); }} />
        </FilterField>
        <FilterField side="book" icon={<UserRound size={16} color={c.primary} />} title="Professional">
          <Picker side="book" value={pro} options={proOptions} onChange={setPro} />
        </FilterField>
      </FilterSheet>
    </>
  );
}

/** The first-time tour: lights up the real buttons on Home one at a time and says what each does. */
const HOME_TOUR: TourStep[] = [
  { title: 'Welcome to Closebuy', body: 'Let’s take a minute to show you around, so you know where everything is. Tap Next to start.' },
  { target: 'side-switch', title: 'Shop or Book', body: 'Shop is for things you buy from shops and markets near you. Switch to Book for services like hair, nails, repairs and cleaning.' },
  { target: 'search', title: 'Search', body: 'Type what you need, like “cake” or “ankara”, or a shop’s name. The list updates as you type.' },
  { target: 'filters', title: 'Filters', body: 'Tap here to choose a city or area, use Near me, type an address, or see one shop’s items only.' },
  { target: 'product', title: 'An item', body: 'Each photo shows the shop and how far it is from you. A green Nearby tag means it’s close. Tap the card to see details, colours and sizes.' },
  { target: 'add-to-cart', title: 'Add to Cart', body: 'Puts the item straight in your cart. If it comes in colours or sizes, we open it first so you can choose.' },
  { target: 'tab-cart', title: 'Cart and checkout', body: 'Check out here. Choose delivery (priced by distance, from ₦1,000) or pick it up yourself, then pay online or from your wallet.' },
  { target: 'tab-activity', title: 'Orders', body: 'Follow your order and your rider live, find your pickup code, or send a rider on an errand to buy something for you.' },
  { target: 'tab-account', title: 'Account and wallet', body: 'Your profile and your wallet live here. Top up to pay faster at checkout; refunds come back to your wallet.' },
  { target: 'bell', title: 'Notifications', body: 'Order updates, booking reminders and messages from shops show up here.' },
  { title: 'You’re all set', body: 'You can replay this tour any time from Account → App tour.' },
];

export default function Home() {
  const { side, setSide, c } = useSide();
  const tour = useQuickTour();
  const { pinPrompt, locked } = useSession();
  // The tour is a full-screen overlay, so it only shows while Home itself is on screen: never on top of the
  // PIN set-up, Change PIN or the app lock (or any other screen opened over Home).
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const showTour = tour.open && side === 'shop' && focused && !pinPrompt && !locked;
  // The tour walks through the Shop side first.
  useEffect(() => {
    if (tour.open && side !== 'shop') setSide('shop');
  }, [tour.open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ask for location once, after the first-time tour is closed, then keep the delivery address set to where the customer is.
  useAutoLocation(tour.ready && !tour.open);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {side === 'shop' ? <ShopHome /> : <BookHome />}
      <SpotlightTour visible={showTour} steps={HOME_TOUR} onClose={tour.close} doneLabel="Start shopping" />
    </View>
  );
}
