import { NEAR_KM, formatDistance } from '@/lib/distance';
import { router } from 'expo-router';
import { BadgeCheck, CalendarCheck, Check, Clock, Images, MapPin, ShoppingCart, Store, ThumbsUp, UserRound, Zap } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { useCart } from '@/lib/cart';
import { duration } from '@/lib/format';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useColors } from '@/lib/side';
import { categoryLabel, initials } from '@/lib/service-categories';
import { naira, radius } from '@/lib/theme';
import type { Product, PublicProvider, PublicService, Vendor } from '@/lib/types';
import { Bounce, PressScale } from './motion';
import { TourTarget } from './Spotlight';
import { Img, Row, Txt } from './ui';

export const priceOf = (p: Product) => (p.isAwoof && p.discountPrice ? p.discountPrice : p.price);

/** "-16%" for an Awoof deal, or null. */
export const percentOff = (p: Product) => (p.isAwoof && p.discountPrice && p.discountPrice < p.price ? `-${Math.round((1 - p.discountPrice / p.price) * 100)}%` : null);

export function useGridWidth(cols = 2, pad = 20, gap = 12) {
  const { width } = useWindowDimensions();
  const w = Math.min(width, 720);
  return Math.floor((w - pad * 2 - gap * (cols - 1)) / cols);
}

/** A dark fade at the bottom of a photo so white text on it stays readable (no gradient library needed). */
export function PhotoShade({ height = 76 }: { height?: number }) {
  // One smooth gradient (stacked bands left thin light lines between them on Android).
  const id = useRef(`shade${Math.random().toString(36).slice(2)}`).current;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity={0} />
            <Stop offset="0.45" stopColor="#000" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#000" stopOpacity={0.75} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Green "Nearby" tag on a photo, for shops and professionals within NEAR_KM. */
export function NearbyTag() {
  return (
    <View style={{ position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#16a34a', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <MapPin size={11} color="#fff" />
      <Txt size={11} weight="700" color="#fff">Nearby</Txt>
    </View>
  );
}

/** Adds the item to the cart, or opens it when a colour/size has to be chosen first. */
export function useQuickAdd() {
  const cart = useCart();
  const [added, setAdded] = useState<string | null>(null);
  const add = (p: Product) => {
    if (p.stock === 0) return;
    if (p.colors?.length || p.sizes?.length) return router.push(`/product/${p.id}?vendor=${p.vendorId}`);
    cart.add(p, 1);
    setAdded(p.id);
    setTimeout(() => setAdded((cur) => (cur === p.id ? null : cur)), 1500);
  };
  return { add, added };
}

/**
 * A product in the grid, laid out like the website's: the photo with the shop and where it is on it
 * (and a Nearby tag when it's close), then the name, price and an Add to Cart button.
 */
export function ProductCard({ p, vendor, width, km, onAdd, added, tour }: { p: Product; vendor?: Vendor; width: number; km?: number; onAdd?: (p: Product) => void; added?: boolean; tour?: boolean }) {
  // The first card on Home is the one the app tour points at.
  const mark = (id: string, node: ReactNode) => (tour ? <TourTarget id={id}>{node}</TourTarget> : node);
  const c = useColors('shop');
  const off = percentOff(p);
  const out = p.stock === 0;
  const choose = !!(p.colors?.length || p.sizes?.length);
  const open = () => router.push(`/product/${p.id}?vendor=${p.vendorId}`);
  const where = km != null ? `${formatDistance(km)} away` : vendor ? vendor.city || vendor.locationTag || '' : '';
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${p.name}, ${naira(priceOf(p))}`}
      onPress={open}
      scaleTo={0.97}
      style={{ width, backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}
    >
      {mark('product', <View>
        <Img uri={p.imageUrl} style={{ width, height: width * 0.92, opacity: out ? 0.55 : 1 }} radius={0} />
        <PhotoShade />
        {off ? (
          <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Txt size={10} weight="800" color={c.onPrimary}>{off}</Txt>
          </View>
        ) : out ? (
          <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(20,20,20,0.85)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Txt size={10} weight="700" color="#fff">Sold out</Txt>
          </View>
        ) : null}
        {km != null && km <= NEAR_KM ? <NearbyTag /> : null}
        {vendor ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 8, right: 8, bottom: 7, gap: 1 }}>
            <Row gap={4}>
              <Store size={12} color="#fff" />
              <Txt size={11} weight="700" color="#fff" numberOfLines={1} style={{ flex: 1 }}>{vendor.businessName}</Txt>
            </Row>
            {where ? (
              <Row gap={4}>
                <MapPin size={10} color="rgba(255,255,255,0.9)" />
                <Txt size={10} color="rgba(255,255,255,0.9)" numberOfLines={1} style={{ flex: 1 }}>{where}</Txt>
              </Row>
            ) : null}
          </View>
        ) : null}
      </View>)}
      <View style={{ padding: 10, gap: 6 }}>
        <Txt size={13} weight="700" numberOfLines={1} side="shop">{p.name}</Txt>
        <Row gap={6}>
          <Txt size={15} weight="800" side="shop" color={c.primary}>{naira(priceOf(p))}</Txt>
          {off ? <Txt size={11} muted side="shop" style={{ textDecorationLine: 'line-through' }}>{naira(p.price)}</Txt> : null}
        </Row>
        {onAdd ? mark('add-to-cart', 
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={out ? 'Sold out' : choose ? `Choose options for ${p.name}` : `Add ${p.name} to cart`}
            disabled={out}
            scaleTo={0.92}
            onPress={() => onAdd(p)}
            style={{ height: 38, borderRadius: 10, backgroundColor: added ? c.primary : c.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: out ? 0.45 : 1 }}
          >
            <Bounce value={added ? 1 : 0}>{added ? <Check size={15} color={c.onPrimary} /> : <ShoppingCart size={15} color={c.onAccent} />}</Bounce>
            <Txt size={13} weight="700" color={added ? c.onPrimary : c.onAccent} numberOfLines={1}>{out ? 'Sold out' : added ? 'Added' : choose ? 'Choose options' : 'Add to Cart'}</Txt>
          </PressScale>,
        ) : null}
      </View>
    </PressScale>
  );
}

/** A small product tile for side-scrolling rows ("More from this shop"): photo, name and price. */
export function MiniProductCard({ p, width = 140 }: { p: Product; width?: number }) {
  const c = useColors('shop');
  const off = percentOff(p);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${p.name}, ${naira(priceOf(p))}`}
      scaleTo={0.96}
      onPress={() => router.push(`/product/${p.id}?vendor=${p.vendorId}`)}
      style={{ width, backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}
    >
      <Img uri={p.imageUrl} style={{ width, height: width * 0.9, opacity: p.stock === 0 ? 0.55 : 1 }} radius={0} />
      {off ? (
        <View style={{ position: 'absolute', top: 6, left: 6, backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
          <Txt size={10} weight="800" color={c.onPrimary}>{off}</Txt>
        </View>
      ) : null}
      <View style={{ padding: 8, gap: 2 }}>
        <Txt side="shop" size={12} weight="700" numberOfLines={1}>{p.name}</Txt>
        <Txt side="shop" size={13} weight="800" color={c.primary}>{naira(priceOf(p))}</Txt>
      </View>
    </PressScale>
  );
}

/**
 * A service you can book, the twin of a product card (as on the website): a cover with who and where,
 * then the service, price, length, portfolio and a Book button.
 */
export function ServiceCard({ p, s, km, width, compact }: { p: PublicProvider; s: PublicService; km?: number; width?: number; compact?: boolean }) {
  const c = useColors('book');
  const h = compact ? 140 : 180;
  return (
    <View style={{ width, backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${p.businessName}'s page`} onPress={() => router.push(`/provider/${p.slug}`)}>
        {s.cover ? (
          <Img uri={s.cover} style={{ width: '100%', height: h }} radius={0} />
        ) : (
          <View style={{ width: '100%', height: h, backgroundColor: c.dark ? '#1c2030' : c.ink, alignItems: 'flex-end', padding: 14 }}>
            <Txt size={44} weight="800" color="rgba(255,255,255,0.12)">{initials(p.businessName)}</Txt>
          </View>
        )}
        <PhotoShade height={84} />
        {p.nextFree?.today ? (
          <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(16,185,129,0.92)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Txt size={11} weight="700" color="#fff">Free today</Txt>
          </View>
        ) : null}
        {km != null && km <= NEAR_KM ? <NearbyTag /> : null}
        <View pointerEvents="none" style={{ position: 'absolute', left: 12, right: 12, bottom: 9, gap: 1 }}>
          <Row gap={5}>
            <UserRound size={13} color="#fff" />
            <Txt size={13} weight="700" color="#fff" numberOfLines={1} style={{ flex: 1 }}>{p.businessName}</Txt>
          </Row>
          <Row gap={5}>
            <MapPin size={11} color="rgba(255,255,255,0.9)" />
            <Txt size={11} color="rgba(255,255,255,0.9)" numberOfLines={1} style={{ flex: 1 }}>{km != null ? `${formatDistance(km)} away · ${p.area}` : `${p.area}, ${p.city}`}</Txt>
          </Row>
        </View>
      </Pressable>
      <View style={{ padding: 14, gap: 10 }}>
        <Txt side="book" size={compact ? 16 : 18} weight="800" numberOfLines={1}>{s.name}</Txt>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={4} style={{ alignItems: 'baseline' }}>
            {s.priceFrom ? <Txt side="book" size={11} muted>from</Txt> : null}
            <Txt side="book" size={16} weight="800" color={c.primary}>{naira(s.price)}</Txt>
          </Row>
          <Row gap={4}>
            <Clock size={12} color={c.muted} />
            <Txt side="book" size={12} muted>{duration(s.durationMin)}</Txt>
          </Row>
        </Row>
        <Pressable
          accessibilityRole="button"
          disabled={!s.portfolioCount}
          onPress={() => router.push(`/portfolio/${s.id}`)}
          style={({ pressed }) => ({ height: 40, borderRadius: 10, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: !s.portfolioCount ? 0.5 : pressed ? 0.8 : 1 })}
        >
          <Images size={15} color={c.text} />
          <Txt side="book" size={13} weight="600">{s.portfolioCount ? `View portfolio (${s.portfolioCount})` : 'No portfolio yet'}</Txt>
        </Pressable>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Book ${s.name}`}
          scaleTo={0.95}
          onPress={() => router.push(`/book/${s.id}?provider=${p.slug}`)}
          style={{ height: 44, borderRadius: 12, backgroundColor: c.dark ? '#ffffff' : c.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, shadowColor: '#ffffff', shadowOpacity: c.dark ? 0.18 : 0, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } }}
        >
          <CalendarCheck size={16} color={c.dark ? '#0b0d13' : c.onInk} />
          <Txt size={15} weight="800" color={c.dark ? '#0b0d13' : c.onInk}>Book now</Txt>
        </PressScale>
      </View>
    </View>
  );
}

export function ProviderBadge({ name, imageUrl, size = 52, side = 'book' }: { name: string; imageUrl?: string | null; size?: number; side?: 'shop' | 'book' }) {
  const c = useColors(side);
  if (imageUrl) return <Img uri={imageUrl} style={{ width: size, height: size }} radius={size * 0.32} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: c.dark ? c.ink : c.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Txt size={size * 0.34} weight="800" color={c.dark ? c.onInk : c.onPrimary}>{initials(name)}</Txt>
    </View>
  );
}

export function ProviderCard({ p, km }: { p: PublicProvider; km?: number }) {
  const c = useColors('book');
  const from = Math.min(...p.services.map((s) => s.price));
  const cover = p.services.find((s) => s.cover)?.cover;
  const open = () => router.push(`/provider/${p.slug}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.businessName}
      onPress={open}
      style={({ pressed }) => ({ backgroundColor: c.card, borderRadius: 22, borderWidth: 1, borderColor: c.border, padding: 10, flexDirection: 'row', gap: 12, marginBottom: 12, opacity: pressed ? 0.85 : 1 })}
    >
      {cover ? <Img uri={cover} style={{ width: 96, height: 96 }} radius={16} /> : <ProviderBadge name={p.businessName} imageUrl={p.imageUrl} size={96} />}
      <View style={{ flex: 1, paddingVertical: 2, gap: 3 }}>
        <Row gap={4}>
          <Txt side="book" size={15} weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>{p.businessName}</Txt>
          <BadgeCheck size={15} color={c.primary} />
        </Row>
        <Txt side="book" size={12} muted numberOfLines={1}>{categoryLabel(p.category)} · {km != null ? `${formatDistance(km)} · ` : ''}{p.area}</Txt>
        {p.reviews?.total ? (
          <Row gap={4}>
            <ThumbsUp size={12} color={c.success} />
            <Txt side="book" size={12} weight="700">{p.reviews.percent}%</Txt>
            <Txt side="book" size={12} muted>({p.reviews.total})</Txt>
          </Row>
        ) : null}
        <Row gap={5}>
          <Clock size={12} color={c.muted} />
          <Txt side="book" size={12} muted numberOfLines={1}>{p.nextFree ? `Free ${p.nextFree.label}` : 'Fully booked this week'}</Txt>
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: 'auto' }}>
          <Row gap={4}>
            {p.instantBooking ? <Zap size={12} color={c.primary} /> : null}
            <Txt side="book" size={12} weight="700">from {naira(from)}</Txt>
          </Row>
          <View style={{ backgroundColor: c.ink, borderRadius: 10, paddingHorizontal: 14, height: 32, justifyContent: 'center' }}>
            <Txt size={12} weight="800" color={c.onInk}>Book</Txt>
          </View>
        </Row>
      </View>
    </Pressable>
  );
}

export function StoreCard({ v, onPress, km }: { v: Vendor; onPress?: () => void; km?: number }) {
  const c = useColors('shop');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={v.businessName}
      onPress={onPress ?? (() => router.push(`/store/${v.id}`))}
      style={({ pressed }) => ({ width: 152, marginRight: 12, backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: 10, gap: 8, opacity: pressed ? 0.85 : 1 })}
    >
      <Img uri={v.imageUrl} style={{ width: 130, height: 78 }} radius={14} />
      <View>
        <Row gap={4}>
          <Txt size={13} weight="700" side="shop" numberOfLines={1} style={{ flexShrink: 1 }}>{v.businessName}</Txt>
          {v.registered ? <RegisteredBadge compact /> : null}
        </Row>
        <Row gap={4}>
          <MapPin size={11} color={c.muted} />
          <Txt size={11} muted side="shop" numberOfLines={1} style={{ flex: 1 }}>{km != null ? `${formatDistance(km)} away` : v.city}</Txt>
        </Row>
        {km != null && km <= NEAR_KM ? <Txt size={11} side="shop" color={c.success} weight="700" numberOfLines={1}>Nearby</Txt> : null}
        {v.reviews?.total ? (
          <Row gap={3}>
            <ThumbsUp size={11} color={c.success} />
            <Txt size={11} side="shop" muted numberOfLines={1}>{v.reviews.percent}% · {v.reviews.total}</Txt>
          </Row>
        ) : null}
      </View>
    </Pressable>
  );
}

/** "Registered business": the shop showed Closebuy its CAC registration. */
export function RegisteredBadge({ compact }: { compact?: boolean }) {
  const c = useColors('shop');
  if (compact) return <BadgeCheck size={14} color={c.primary} accessibilityLabel="Registered business" />;
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 10, paddingVertical: 4 }}>
      <BadgeCheck size={14} color={c.primary} />
      <Txt side="shop" size={12} weight="700">Registered business</Txt>
    </View>
  );
}
