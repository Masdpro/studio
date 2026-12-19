import { router } from 'expo-router';
import { ChevronDown, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SetupChecklist } from '@/components/SetupChecklist';
import { PressScale } from '@/components/motion';
import { Row, Txt } from '@/components/ui';
import { useCart } from '@/lib/cart';
import { useShopperPosition } from '@/lib/distance';
import { useFirstCart } from '@/lib/first-cart';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';

/**
 * A new customer's first steps on Home: account (done), delivery location, then the first item in the
 * cart (the first core action). Shown as a slim bar with the next step, so products stay in view; tap it
 * to see every step. When the first item goes in the cart, a tip over the Cart tab takes over.
 */
export function GettingStarted() {
  const c = useColors('shop');
  const { count } = useCart();
  const pos = useShopperPosition();
  const { state, finish } = useFirstCart();
  const [open, setOpen] = useState(false);
  // The first item in the cart is celebrated by a tip over the Cart tab (see TabBar), not here.
  if (state === undefined || state === 'done' || state === 'celebrate') return null;

  const steps = [
    { label: 'Create your account', done: true },
    { label: 'Set your delivery location', detail: 'So we show shops near you and price delivery right', done: !!pos, onPress: () => router.push('/setup') },
    { label: 'Add your first item to the cart', detail: 'Tap Add to Cart on anything you like below', done: count > 0, main: true },
  ];
  if (open) return <SetupChecklist side="shop" style={{ marginTop: 14 }} onDismiss={finish} title="Get started" subtitle="Three quick steps to your first order." steps={steps} />;

  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  if (!next) return null;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`Get started, ${done} of ${steps.length} done. Next: ${next.label}`}
      scaleTo={0.98}
      onPress={() => setOpen(true)}
      style={{ marginTop: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: c.primary, backgroundColor: c.dark ? c.card : '#ffffff', paddingVertical: 10, paddingLeft: 12, paddingRight: 10 }}
    >
      <Row gap={10}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Txt size={12} weight="800" color={c.primary}>{`${done}/${steps.length}`}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt side="shop" size={11} weight="700" color={c.primary}>GET STARTED</Txt>
          <Txt side="shop" size={14} weight="700" numberOfLines={1}>{next.label}</Txt>
        </View>
        <ChevronDown size={18} color={c.muted} />
        <Pressable accessibilityRole="button" accessibilityLabel="Hide" hitSlop={10} onPress={finish}>
          <X size={16} color={c.muted} />
        </Pressable>
      </Row>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: c.soft, marginTop: 9, overflow: 'hidden' }}>
        <View style={{ width: `${(done / steps.length) * 100}%`, height: 4, backgroundColor: c.primary }} />
      </View>
    </PressScale>
  );
}
