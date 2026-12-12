import { router, Stack } from 'expo-router';
import { Bike, CalendarCheck, ChevronRight, ShoppingBag, Store, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Txt } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';

type Choice = { id: 'shop' | 'vendor' | 'delivery_agent' | 'provider'; icon: LucideIcon; title: string; body: string; tint: string };

const CHOICES: Choice[] = [
  { id: 'shop', icon: ShoppingBag, title: 'Shop and book', body: 'Buy from shops near you and book trusted pros.', tint: '#ff8f66' },
  { id: 'vendor', icon: Store, title: 'Sell my products', body: 'Open a store, upload your stock and get orders from people nearby.', tint: '#0f766e' },
  { id: 'provider', icon: CalendarCheck, title: 'Offer my services', body: 'Hair, nails, repairs, cleaning, events and more. Get booked and paid.', tint: '#7c3aed' },
  { id: 'delivery_agent', icon: Bike, title: 'Deliver orders', body: 'Earn by picking up and delivering orders in your area.', tint: '#2563eb' },
];

/**
 * Step 2 of sign-up: what the new customer wants to do. Shopping goes home; selling, delivering or offering
 * a service goes straight to setting that business up (then its dashboard's setup checklist).
 */
export default function GetStarted() {
  const c = useColors('shop');
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const [pick, setPick] = useState<Choice['id']>('shop');
  const first = user?.name?.split(' ')[0];
  const go = () => router.replace(pick === 'shop' ? '/' : (`/register?kind=${pick}` as never));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}>
        <Txt size={13} weight="700" color={c.primary}>Step 2 of 2</Txt>
        <Txt size={26} weight="800" style={{ marginTop: 4 }}>{first ? `Welcome, ${first}!` : 'Welcome!'}</Txt>
        <Txt muted style={{ marginTop: 6, marginBottom: 18, lineHeight: 21 }}>How would you like to use Closebuy? You can always add more from Account later.</Txt>
        {CHOICES.map((ch) => {
          const on = pick === ch.id;
          const Icon = ch.icon;
          return (
            <Pressable
              key={ch.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setPick(ch.id)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginBottom: 10, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.card, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: ch.tint, alignItems: 'center', justifyContent: 'center' }}>
                <Icon color="#fff" size={22} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt weight="800">{ch.title}</Txt>
                <Txt size={13} muted style={{ marginTop: 2, lineHeight: 18 }}>{ch.body}</Txt>
              </View>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.primary : c.border, alignItems: 'center', justifyContent: 'center' }}>
                {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} /> : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, gap: 8 }}>
        <Button title={pick === 'shop' ? 'Start shopping' : 'Continue to set up'} onPress={go} icon={pick === 'shop' ? undefined : <ChevronRight color={c.onPrimary} size={18} />} />
        {pick !== 'shop' ? <Txt size={12} muted center>We’ll walk you through it: your details first, then a short setup checklist.</Txt> : null}
      </View>
    </View>
  );
}
