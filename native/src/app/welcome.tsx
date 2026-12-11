import { Redirect, router, Stack } from 'expo-router';
import { Bike, CalendarCheck, ShieldCheck, ShoppingBag, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Image } from 'expo-image';
import { ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SocialButtons } from '@/components/SocialButtons';
import { Button, Row, Txt } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';

const SLIDES: { icon: LucideIcon; title: string; body: string; tint: string }[] = [
  { icon: ShoppingBag, title: 'Shops near you, online', body: 'Buy from verified shops and markets in your area: food, groceries, fashion and everyday things.', tint: '#ff8f66' },
  { icon: CalendarCheck, title: 'Book trusted pros', body: 'Hair, nails, repairs, cleaning and more, with real prices and free times.', tint: '#7c3aed' },
  { icon: Bike, title: 'Delivered or picked up', body: 'A local rider brings it, priced by distance, or collect it yourself with a code.', tint: '#2563eb' },
  { icon: ShieldCheck, title: 'Your money is protected', body: 'Pay in the app. Shops are paid only after you get your order, and refunds go to your wallet.', tint: '#16a34a' },
];

/** The first screen for someone without an account: what Closebuy is, then create an account or sign in. */
export default function Welcome() {
  const { user } = useSession();
  const c = useColors('shop');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  if (user) return <Redirect href="/" />;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / width));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Row gap={8} style={{ paddingHorizontal: 20 }}>
        <Image source={require('../../assets/logo-mark.png')} style={{ width: 26, height: 34 }} contentFit="contain" accessibilityLabel="Closebuy" />
        <Txt size={20} weight="800" color={c.primary}>Closebuy</Txt>
      </Row>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {SLIDES.map((s) => (
          <View key={s.title} style={{ width, paddingHorizontal: 28, justifyContent: 'center', alignItems: 'center' }}>
            <View style={{ width: 160, height: 160, borderRadius: 80, backgroundColor: `${s.tint}22`, alignItems: 'center', justifyContent: 'center', marginBottom: 32 }}>
              <View style={{ width: 100, height: 100, borderRadius: radius.xl, backgroundColor: s.tint, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] }}>
                <s.icon color="#fff" size={46} strokeWidth={2.2} />
              </View>
            </View>
            <Txt size={26} weight="800" center style={{ letterSpacing: -0.5 }}>{s.title}</Txt>
            <Txt size={16} center color={c.muted} style={{ marginTop: 12, lineHeight: 23, maxWidth: 340 }}>{s.body}</Txt>
          </View>
        ))}
      </ScrollView>
      <Row gap={6} style={{ justifyContent: 'center', marginBottom: 22 }}>
        {SLIDES.map((s, n) => <View key={s.title} style={{ width: n === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: n === i ? c.primary : c.border }} />)}
      </Row>
      <View style={{ paddingHorizontal: 20, gap: 10 }}>
        <SocialButtons onError={setErr} />
        {err ? <Txt size={13} center color={c.danger}>{err}</Txt> : null}
        <Button title="Sign up with email" onPress={() => router.push('/register')} />
        <Button kind="secondary" title="I already have an account" onPress={() => router.push('/sign-in')} />
        <Txt size={12} muted center style={{ marginTop: 4 }}>Selling, delivering or offering a service? Create your account first, then add your business from Account.</Txt>
      </View>
    </View>
  );
}
