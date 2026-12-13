import { router } from 'expo-router';
import { SetupChecklist } from '@/components/SetupChecklist';
import { useCart } from '@/lib/cart';
import { useShopperPosition } from '@/lib/distance';
import { useFirstCart } from '@/lib/first-cart';

/**
 * A new customer's first steps on Home: account (done), delivery location, then the first item in the
 * cart (the first core action). When that happens, a short "well done" note points to checkout.
 */
export function GettingStarted() {
  const { count } = useCart();
  const pos = useShopperPosition();
  const { state, finish } = useFirstCart();
  // The first item in the cart is celebrated by a tip over the Cart tab (see TabBar), not here.
  if (state === undefined || state === 'done' || state === 'celebrate') return null;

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
