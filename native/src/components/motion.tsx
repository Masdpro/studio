import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '@/lib/side';
import { radius as R, type Side } from '@/lib/theme';

/**
 * Small motion pieces that make the app feel responsive: things shrink a little under your finger and
 * spring back, content fades in, loading shows the shape of what's coming, and counters bounce.
 * Built on React Native's own Animated, so changes here go out as over-the-air updates.
 */

const native = Platform.OS !== 'web';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressScaleProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number; children?: ReactNode };

/** A Pressable that shrinks slightly while pressed and springs back when let go. */
export function PressScale({ style, scaleTo = 0.96, onPressIn, onPressOut, disabled, children, ...rest }: PressScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number, fast?: boolean) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: native, speed: fast ? 40 : 18, bounciness: fast ? 0 : 10 }).start();
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) to(scaleTo, true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        onPressOut?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Fades and slides its content up into place when it first appears. */
export function FadeIn({ children, delay = 0, style, distance = 14 }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle>; distance?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 320, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Springs its content bigger and back whenever `value` goes up (a cart count, say). */
export function Bounce({ value, children, style }: { value: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const scale = useRef(new Animated.Value(1)).current;
  const last = useRef(value);
  useEffect(() => {
    const before = last.current;
    last.current = value;
    const up = typeof value === 'number' && typeof before === 'number' ? value > before : value !== before && value != null;
    if (!up) return;
    scale.setValue(1);
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.45, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: native, speed: 14, bounciness: 14 }),
    ]).start();
  }, [value, scale]);
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** A gently pulsing placeholder block, the shape of content that's still loading. */
export function Skeleton({ width, height, radius = R.sm, style, side }: { width?: number | `${number}%`; height: number; radius?: number; style?: StyleProp<ViewStyle>; side?: Side }) {
  const c = useColors(side);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: c.soft, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }, style]} />;
}

/** Two columns of product-card shapes while the shop list loads. */
export function ProductGridSkeleton({ width, rows = 3, pad = 20 }: { width: number; rows?: number; pad?: number }) {
  const c = useColors('shop');
  return (
    <View accessibilityLabel="Loading" style={{ gap: 12 }}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: pad }}>
          {[0, 1].map((n) => (
            <View key={n} style={{ width, borderRadius: R.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, overflow: 'hidden' }}>
              <Skeleton side="shop" height={width * 0.92} radius={0} />
              <View style={{ padding: 10, gap: 8 }}>
                <Skeleton side="shop" height={12} width="80%" />
                <Skeleton side="shop" height={14} width="45%" />
                <Skeleton side="shop" height={38} radius={10} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Service-card shapes while the Book list loads. */
export function ServiceListSkeleton({ count = 2, pad = 20 }: { count?: number; pad?: number }) {
  const c = useColors('book');
  return (
    <View accessibilityLabel="Loading" style={{ gap: 16, paddingHorizontal: pad }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, overflow: 'hidden' }}>
          <Skeleton side="book" height={180} radius={0} />
          <View style={{ padding: 14, gap: 8 }}>
            <Skeleton side="book" height={14} width="60%" />
            <Skeleton side="book" height={12} width="35%" />
            <Skeleton side="book" height={44} radius={12} />
          </View>
        </View>
      ))}
    </View>
  );
}
