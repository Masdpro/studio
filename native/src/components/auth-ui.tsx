import { router } from 'expo-router';
import { ArrowLeft, Bike, CalendarCheck, Delete, Eye, EyeOff, ShoppingBag, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Txt } from '@/components/ui';
import { CORAL } from '@/lib/theme';

/**
 * The look of the welcome and sign-in screens: a coral brand hero, then a clean white surface with big
 * left-aligned titles, filled inputs and one strong dark button (the Uber / Revolut / Airbnb pattern).
 */
export const A = {
  bg: '#ffffff',
  text: '#16120f',
  muted: '#6f6a64',
  line: '#ebe8e3',
  field: '#f4f2ee',
  ink: '#16120f',
  coral: CORAL,
  coralDeep: '#f2683c',
  danger: '#d93c3c',
};

/** The coral background with a soft diagonal light. */
export function CoralBackdrop() {
  return (
    <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffa47f" />
          <Stop offset="1" stopColor={A.coralDeep} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#g)" />
    </Svg>
  );
}

/** Three tilted cards — shops, pros, delivery — as the hero picture. */
export function HeroCollage({ scale = 1 }: { scale?: number }) {
  const card = (Icon: LucideIcon, label: string, tint: string, rotate: string, style: object) => (
    <View style={[{ position: 'absolute', width: 116 * scale, paddingVertical: 16 * scale, paddingHorizontal: 14 * scale, borderRadius: 22 * scale, backgroundColor: '#fff', transform: [{ rotate }], shadowColor: '#7a2d10', shadowOpacity: 0.22, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 8 }, style]}>
      <View style={{ width: 40 * scale, height: 40 * scale, borderRadius: 12 * scale, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
        <Icon color="#fff" size={20 * scale} strokeWidth={2.4} />
      </View>
      <Txt size={15 * scale} weight="800" color={A.text} style={{ marginTop: 10 * scale }}>{label}</Txt>
      <View style={{ height: 6 * scale, width: '70%', borderRadius: 3, backgroundColor: A.field, marginTop: 8 * scale }} />
      <View style={{ height: 6 * scale, width: '45%', borderRadius: 3, backgroundColor: A.field, marginTop: 5 * scale }} />
    </View>
  );
  return (
    <View style={{ width: 340 * scale, height: 196 * scale, alignSelf: 'center' }}>
      {card(CalendarCheck, 'Book pros', '#7c3aed', '-8deg', { left: 0, top: 56 * scale })}
      {card(Bike, 'Delivery', '#2563eb', '7deg', { right: 0, top: 64 * scale })}
      {card(ShoppingBag, 'Shops', A.coralDeep, '-2deg', { left: 112 * scale, top: 0 })}
    </View>
  );
}

/** The white auth page: back arrow, scrolls above the keyboard, footer pinned to the bottom. */
export function AuthPage({ children, footer, back = true }: { children: ReactNode; footer?: ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: A.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, height: insets.top + 54 }}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
            <ArrowLeft color={A.text} size={24} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: 16 }}>
        {children}
      </ScrollView>
      {footer ? <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 16, paddingTop: 8 }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function AuthTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ marginTop: 8, marginBottom: 28 }}>
      <Txt size={30} weight="800" color={A.text} style={{ letterSpacing: -0.6, lineHeight: 36 }}>{title}</Txt>
      {sub ? <Txt size={16} color={A.muted} style={{ marginTop: 8, lineHeight: 23 }}>{sub}</Txt> : null}
    </View>
  );
}

/** A filled input (no label box): placeholder inside, coral ring when focused, eye toggle for passwords. */
export function AuthInput({ secureTextEntry, error, ...props }: TextInputProps & { error?: string | null }) {
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 58, borderRadius: 16, backgroundColor: A.field, borderWidth: 2, borderColor: error ? A.danger : focus ? A.coral : A.field, paddingHorizontal: 18 }}>
        <TextInput
          placeholderTextColor="#9c968f"
          {...props}
          secureTextEntry={secureTextEntry && !show}
          onFocus={(e) => { setFocus(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); props.onBlur?.(e); }}
          style={{ flex: 1, fontSize: 17, color: A.text, fontFamily: 'PlusJakartaSans_500Medium', outlineStyle: 'none' } as never}
        />
        {secureTextEntry ? (
          <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} hitSlop={10} onPress={() => setShow((s) => !s)}>
            {show ? <EyeOff size={20} color={A.muted} /> : <Eye size={20} color={A.muted} />}
          </Pressable>
        ) : null}
      </View>
      {error ? <Txt size={14} color={A.danger} style={{ marginTop: 8 }}>{error}</Txt> : null}
    </View>
  );
}

/** Full-width button: dark (main), outline, or white (on the coral hero). */
export function AuthButton({ title, onPress, kind = 'dark', loading, disabled, icon }: { title: string; onPress?: () => void; kind?: 'dark' | 'outline' | 'light'; loading?: boolean; disabled?: boolean; icon?: ReactNode }) {
  const bg = kind === 'dark' ? A.ink : kind === 'light' ? '#fff' : 'transparent';
  const fg = kind === 'dark' ? '#fff' : A.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => ({ height: 56, borderRadius: 28, backgroundColor: bg, borderWidth: kind === 'outline' ? 1.5 : 0, borderColor: A.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, opacity: disabled ? 0.35 : pressed ? 0.85 : 1 })}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon}
          <Txt size={16} weight="700" color={fg}>{title}</Txt>
        </>
      )}
    </Pressable>
  );
}

/** Initials in a coral circle. */
export function Avatar({ text, size = 44 }: { text: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: A.coral, alignItems: 'center', justifyContent: 'center' }}>
      <Txt size={size * 0.36} weight="800" color="#fff">{text}</Txt>
    </View>
  );
}

/**
 * Four big rounded boxes for the PIN (the current one ringed in coral, typed ones show a dot); they turn red
 * after a wrong PIN.
 */
export function PinBoxes({ length, error, compact }: { length: number; error?: boolean; compact?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
      {[0, 1, 2, 3].map((i) => {
        const active = i === length && !error;
        return (
          <View key={i} style={{ padding: 3, borderRadius: 20, backgroundColor: active ? 'rgba(255,143,102,0.16)' : 'transparent' }}>
            <View style={{ width: compact ? 54 : 62, height: compact ? 58 : 70, borderRadius: compact ? 15 : 17, backgroundColor: '#fff', borderWidth: active ? 2 : 1.5, borderColor: error ? A.danger : active ? A.coral : '#e6e2dc', alignItems: 'center', justifyContent: 'center' }}>
              {i < length ? <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: error ? A.danger : A.text }} /> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** The number pad: wide soft-grey pill keys, delete bottom right, an optional key bottom left (fingerprint). */
export function PinPad({ onDigit, onDelete, left, disabled, compact }: { onDigit: (d: string) => void; onDelete: () => void; left?: ReactNode; disabled?: boolean; compact?: boolean }) {
  const h = compact ? 50 : 62;
  const gap = compact ? 10 : 14;
  const key = (label: string, onPress: () => void, content?: ReactNode, a11y?: string, bare?: boolean) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, height: h, borderRadius: h / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#ebe8e3' : bare ? 'transparent' : '#f6f5f3' })}
    >
      {content ?? <Txt size={compact ? 24 : 28} weight="600" color={A.text}>{label}</Txt>}
    </Pressable>
  );
  const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']];
  return (
    <View style={{ gap }}>
      {rows.map((r) => (
        <View key={r[0]} style={{ flexDirection: 'row', gap }}>{r.map((d) => key(d, () => onDigit(d)))}</View>
      ))}
      <View style={{ flexDirection: 'row', gap }}>
        <View style={{ flex: 1, height: h, alignItems: 'center', justifyContent: 'center' }}>{left}</View>
        {key('0', () => onDigit('0'))}
        {key('del', onDelete, <Delete size={24} color={A.text} />, 'Delete')}
      </View>
    </View>
  );
}

/** The soft warm wash at the top of the PIN screens. */
/**
 * The soft peach wash at the top of the PIN screens. Put it straight inside the screen's outer view, the one
 * with no side padding: an absolute child of a padded view stops short of the right edge on Android.
 */
export function WarmWash() {
  const { width } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width, height: 320 }}>
      <Svg width={width} height={320}>
        <Defs>
          <LinearGradient id="w" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffe9de" />
            <Stop offset="1" stopColor="#ffffff" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={320} fill="url(#w)" />
      </Svg>
    </View>
  );
}
