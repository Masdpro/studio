import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { CalendarCheck, House, Receipt, ShoppingCart, User } from 'lucide-react-native';
import { TabBar } from '@/components/TabBar';
import { useCart } from '@/lib/cart';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';

export default function TabsLayout() {
  const { side, c } = useSide();
  const { count } = useCart();
  const { user } = useSession();
  const shop = side === 'shop';
  // New here: the welcome screen and sign-up come first.
  if (!user) return <Redirect href="/welcome" />;
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }} />
      <Tabs.Screen
        name="activity"
        options={{ title: shop ? 'Orders' : 'Bookings', tabBarIcon: ({ color, size }) => (shop ? <Receipt color={color} size={size} /> : <CalendarCheck color={color} size={size} />) }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Cart',
          href: shop ? undefined : null,
          tabBarBadge: count ? count : undefined,
          tabBarIcon: ({ color, size }) => <ShoppingCart color={color} size={size} />,
        }}
      />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
