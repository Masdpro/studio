import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { AccountUnlock } from '@/components/AccountUnlock';
import { knownAccounts, type KnownAccount } from '@/lib/known-accounts';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatButton } from '@/components/ChatButton';
import { CartProvider } from '@/lib/cart';
import { PushNotifications } from '@/lib/push';
import { AppUpdates } from '@/lib/app-updates';
import { LiveUpdates } from '@/lib/live';
import { queryClient } from '@/lib/query';
import { SessionProvider, useSession } from '@/lib/session';
import { SideProvider, useSide } from '@/lib/side';
import { font } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Titles shown while a screen loads (screens refine them once their data arrives).
const TITLES: Record<string, string> = {
  'product/[id]': '',
  'store/[id]': 'Shop',
  'market/[id]': 'Market',
  'order/[id]': 'Order',
  'provider/[slug]': '',
  'book/[serviceId]': 'Book',
  'booking/[id]': 'Booking',
  'portfolio/[serviceId]': 'Photos',
  'errands/index': 'Errands',
  'errands/[id]': 'Errand',
  'verification/index': 'Verification',
  'verification/selfie': 'Selfie check',
  checkout: 'Checkout',
  search: 'Search',
  notifications: 'Notifications',
  profile: 'Profile',
  'delete-account': 'Delete account',
  withdraw: 'Withdraw earnings',
  wallet: 'Wallet',
  'messages/index': 'Messages',
  'messages/[id]': '',
  'chat/index': 'Chat',
  'chat/help': '',
};

export const unstable_settings = { anchor: '(tabs)' };

function Navigator() {
  const { ready: signedInChecked } = useSession();
  const { c } = useSide();
  const [fontsLoaded, fontError] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  const ready = signedInChecked && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <PushNotifications />
      <AppUpdates />
      <LiveUpdates />
      <PinPrompt />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { ...font('800'), fontSize: 18 },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal', title: 'Sign in' }} />
        <Stack.Screen name="register" options={{ presentation: 'modal', title: 'Create account' }} />
        {Object.entries(TITLES).map(([name, title]) => (
          <Stack.Screen key={name} name={name} options={{ title }} />
        ))}
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="pin-setup" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="setup" options={{ headerShown: false }} />
        <Stack.Screen name="get-started" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false, animation: 'none' }} />
        {['vendor', 'pro', 'agent', 'admin'].map((name) => (
          <Stack.Screen key={name} name={name} options={{ headerShown: false }} />
        ))}
      </Stack>
      <ChatButton />
      <AppLock />
    </>
  );
}

/** The lock over everything when the app opens (or returns after 5 minutes): the PIN or fingerprint. */
function AppLock() {
  const { user, locked, unlock, signOut } = useSession();
  const [account, setAccount] = useState<KnownAccount | null>(null);
  const load = useCallback(() => {
    if (user) void knownAccounts().then((l) => setAccount(l.find((a) => a.email === user.email.toLowerCase()) ?? null));
  }, [user]);
  useEffect(() => { if (locked) load(); }, [locked, load]);
  // Android's back button can't get past the lock.
  useEffect(() => {
    if (!locked) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [locked]);
  if (!locked || !user || !account) return null;
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 }}>
      <AccountUnlock
        account={account}
        onChange={load}
        onDone={unlock}
        onSignOut={async () => {
          await signOut();
          unlock();
          router.replace('/welcome');
        }}
      />
    </View>
  );
}

/** Sign-up and setup screens: the PIN offer waits until they're done (sign-up asks for the PIN itself). */
const PIN_WAITS_ON = [/^\/register/, /^\/get-started/, /^\/pin-setup/, /^\/business-setup/, /^\/setup/, /^\/welcome/, /^\/sign-in/];

/** Right after a full sign-in on a phone without a PIN: offer to create one (once the next screen is up). */
function PinPrompt() {
  const { user, pinPrompt, clearPinPrompt } = useSession();
  const path = usePathname();
  const waiting = PIN_WAITS_ON.some((r) => r.test(path));
  useEffect(() => {
    if (!user || !pinPrompt || waiting) return;
    const t = setTimeout(() => {
      clearPinPrompt();
      router.push('/pin-setup');
    }, 700);
    return () => clearTimeout(t);
  }, [user, pinPrompt, clearPinPrompt, waiting]);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <SideProvider>
            <CartProvider>
              <Navigator />
            </CartProvider>
          </SideProvider>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
