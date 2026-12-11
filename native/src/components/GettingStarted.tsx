import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { PartyPopper, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SetupChecklist } from '@/components/SetupChecklist';
import { Button, Row, Txt } from '@/components/ui';
import { useCart } from '@/lib/cart';
import { useShopperPosition } from '@/lib/distance';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';

const KEY = 'closebuy-first-cart'; // unset → not yet; 'celebrate' → show the well-done note; 'done' → finished

/**
 * A new customer's first steps on Home: account (done), delivery location, then the first item in the
 * cart (the first core action). When that happens, a short "well done" note points to checkout.
 */
export function GettingStarted() {
  const c = useColors('shop');
  const { count } = useCart();
  const pos = useShopperPosition();
  const [state, setState] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setState(v)).catch(() => setState(null));
  }, []);
  // The first time something lands in the cart, celebrate once.
  useEffect(() => {
    if (state === null && count > 0) {
      setState('celebrate');
      AsyncStorage.setItem(KEY, 'celebrate').catch(() => {});
    }
  }, [count, state]);

  if (state === undefined || state === 'done') return null;
  const finish = () => {
    setState('done');
    AsyncStorage.setItem(KEY, 'done').catch(() => {});
  };

  if (state === 'celebrate') {
    return (
      <View style={{ marginTop: 14, borderRadius: radius.lg, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary, padding: 14 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Row gap={10} style={{ flex: 1 }}>
            <PartyPopper color={c.primary} size={22} />
            <View style={{ flex: 1 }}>
              <Txt weight="800">Your first item is in the cart</Txt>
              <Txt size={13} muted>Add more from the same shop, or check out when you’re ready: delivery or pickup, paid safely in the app.</Txt>
            </View>
          </Row>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={finish}>
            <X color={c.muted} size={18} />
          </Pressable>
        </Row>
        <Button small title="Go to cart" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => { finish(); router.navigate('/cart'); }} />
      </View>
    );
  }

  return (
    <SetupChecklist
      side="shop"
      style={{ marginTop: 14 }}
      onDismiss={finish}
      title="Get started"
      subtitle="Three quick steps to your first order."
      steps={[
        { label: 'Create your account', done: true },
        { label: 'Set your delivery location', detail: 'So we show shops near you and price delivery right', done: !!pos, onPress: () => router.push('/setup') },
        { label: 'Add your first item to the cart', detail: 'Tap Add to Cart on anything you like below', done: count > 0, main: true },
      ]}
    />
  );
}
