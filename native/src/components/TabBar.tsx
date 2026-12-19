import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { House, Receipt, ShoppingCart, User, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '@/lib/cart';
import { useFirstCart } from '@/lib/first-cart';
import { useSide } from '@/lib/side';
import { font } from '@/lib/theme';
import { TourTarget } from './Spotlight';
import { tap } from './ui';
import { Bounce } from './motion';

type Item = { key: string; label: string; icon: (color: string) => ReactNode; badge?: number | string; focused: boolean; onPress: () => void };

/** The floating, rounded tab bar itself (cream on the Shop side, frosted navy on the Book side). */
function TabBarView({ items, bottom }: { items: Item[]; bottom: number }) {
  const { c, side } = useSide();
  const first = useFirstCart();
  const cartAt = items.findIndex((it) => it.key === 'cart');
  const showTip = first.state === 'celebrate' && cartAt >= 0;
  const shop = side === 'shop';
  const bg = shop ? 'rgba(251,251,239,0.82)' : 'rgba(27,30,39,0.94)';
  const active = shop ? c.primary : c.text;
  const idle = c.muted;
  // The selected tab's highlight slides across to the new tab instead of jumping.
  const focusedAt = Math.max(0, items.findIndex((it) => it.focused));
  const [rowW, setRowW] = useState(0);
  const slot = rowW ? (rowW - 2 - 12) / items.length : 0;
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  useEffect(() => {
    if (!slot) return;
    const to = 6 + focusedAt * slot + 2;
    if (!placed.current) {
      placed.current = true;
      x.setValue(to);
    } else Animated.spring(x, { toValue: to, useNativeDriver: Platform.OS !== 'web', speed: 16, bounciness: 6 }).start();
  }, [focusedAt, slot, x]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: Math.max(bottom, 12) + 4 }}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => setRowW(e.nativeEvent.layout.width)}
        style={[
          { height: 68, borderRadius: 26, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, shadowColor: shop ? '#70705c' : '#000', shadowOpacity: shop ? 0.28 : 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 14 },
          { borderWidth: 1, borderColor: shop ? c.border : 'rgba(214,218,224,0.12)' },
          Platform.OS === 'web' && ({ backdropFilter: 'blur(18px)' } as object),
        ]}
      >
        {shop && slot && items.some((it) => it.focused) ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 5, width: slot - 4, height: 56, borderRadius: 18, backgroundColor: c.primarySoft, transform: [{ translateX: x }] }} />
        ) : null}
        {items.map((it) => {
          const color = it.focused ? active : idle;
          return (
            <TourTarget key={it.key} id={`tab-${it.key}`} style={{ flex: 1 }}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: it.focused }}
                accessibilityLabel={it.badge ? `${it.label}, ${it.badge}` : it.label}
                onPress={it.onPress}
                style={{ height: 56, marginHorizontal: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: it.focused && shop && !slot ? c.primarySoft : 'transparent' }}
              >
                <Bounce value={it.key === 'cart' ? it.badge : undefined}>
                  {it.icon(color)}
                  {it.badge != null ? (
                    <View style={{ position: 'absolute', top: -6, right: -12 }}>
                      <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.onPrimary, fontSize: 10, ...font('800') }}>{it.badge}</Text>
                      </View>
                    </View>
                  ) : null}
                </Bounce>
                <Text numberOfLines={1} style={{ color, fontSize: 10, ...font(it.focused ? '800' : '600') }}>{it.label}</Text>
              </Pressable>
            </TourTarget>
          );
        })}
      </View>
      {showTip ? (
        // "Your first item is in the cart": a small tip pointing at the Cart tab.
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(bottom, 12) + 4 + 68 + 10, flexDirection: 'row' }}>
          <View style={{ flex: cartAt + 0.5 }} />
          <View style={{ width: 0, alignItems: 'center' }}>
            <View style={{ width: 236, backgroundColor: '#16120f', borderRadius: 16, paddingVertical: 12, paddingLeft: 14, paddingRight: 34, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10, transform: [{ translateX: cartAt >= items.length - 1 ? -70 : cartAt === 0 ? 70 : 0 }] }}>
              <Pressable accessibilityRole="button" onPress={() => { first.finish(); router.navigate('/cart'); }}>
                <Text style={{ color: '#fff', fontSize: 14, ...font('800') }}>Your first item is in the cart</Text>
                <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12.5, marginTop: 2, ...font('500') }}>Check out when you’re ready. Tap to view.</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Close tip" hitSlop={10} onPress={first.finish} style={{ position: 'absolute', top: 10, right: 10 }}>
                <X size={16} color="rgba(255,255,255,0.8)" />
              </Pressable>
            </View>
            <View style={{ width: 14, height: 14, backgroundColor: '#16120f', transform: [{ rotate: '45deg' }], marginTop: -7 }} />
          </View>
          <View style={{ flex: items.length - cartAt - 0.5 }} />
        </View>
      ) : null}
    </View>
  );
}

/** The tab bar on the main tabs (Home, Orders, Cart, Wallet, Account). */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const routes = state.routes.filter((r) => !(descriptors[r.key]?.options as { hidden?: boolean })?.hidden);
  const items: Item[] = routes.map((route) => {
    const { options } = descriptors[route.key];
    const focused = state.routes[state.index]?.key === route.key;
    return {
      key: route.name,
      label: typeof options.title === 'string' ? options.title : route.name,
      icon: (color) => options.tabBarIcon?.({ focused, color, size: 22 }),
      badge: options.tabBarBadge,
      focused,
      onPress: () => {
        const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!focused && !e.defaultPrevented) {
          tap();
          navigateToTab(route.key);
        }
      },
    };
  });
  return <TabBarView items={items} bottom={insets.bottom} />;
}

/**
 * The same tab bar on screens outside the main tabs (like a business dashboard), so the app looks the
 * same everywhere. `current` is the tab to show as selected.
 */
export function AppTabBar({ current = 'account' }: { current?: 'index' | 'activity' | 'cart' | 'account' }) {
  const insets = useSafeAreaInsets();
  const { side } = useSide();
  const { count } = useCart();
  const shop = side === 'shop';
  const to = (path: string) => () => {
    tap();
    router.navigate(path as never);
  };
  const items: Item[] = [
    { key: 'index', label: 'Home', icon: (c) => <House color={c} size={22} />, focused: current === 'index', onPress: to('/') },
    { key: 'activity', label: shop ? 'Orders' : 'Bookings', icon: (c) => <Receipt color={c} size={22} />, focused: current === 'activity', onPress: to('/activity') },
    ...(shop ? [{ key: 'cart', label: 'Cart', icon: (c: string) => <ShoppingCart color={c} size={22} />, badge: count || undefined, focused: current === 'cart', onPress: to('/cart') }] : []),
    { key: 'account', label: 'Account', icon: (c) => <User color={c} size={22} />, focused: current === 'account', onPress: to('/account') },
  ];
  return <TabBarView items={items} bottom={insets.bottom} />;
}
