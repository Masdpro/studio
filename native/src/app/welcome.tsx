import { Redirect, router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountUnlock, Logo } from '@/components/AccountUnlock';
import { A, AuthButton, CoralBackdrop, HeroCollage } from '@/components/auth-ui';
import { Txt } from '@/components/ui';
import { knownAccounts, type KnownAccount } from '@/lib/known-accounts';
import { useSession } from '@/lib/session';

/**
 * The first screen when signed out.
 * - Never used on this phone: a coral brand hero, "Create an account", then "I already have an account".
 * - Used before: only the last account, centred — "Welcome back, Sola", then the PIN (with fingerprint /
 *   Face ID if turned on), or the password / Google if it has no PIN yet. "Not Sola? Sign out" forgets it.
 */
export default function Welcome() {
  const { user } = useSession();
  const [accounts, setAccounts] = useState<KnownAccount[] | null>(null);
  useFocusEffect(useCallback(() => { knownAccounts().then(setAccounts); }, []));
  if (user) return <Redirect href="/" />;
  if (!accounts) return <View style={{ flex: 1, backgroundColor: A.bg }} />;
  return accounts[0] ? <AccountUnlock account={accounts[0]} onChange={() => knownAccounts().then(setAccounts)} onDone={() => router.replace('/')} /> : <FirstLaunch />;
}

function FirstLaunch() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760;
  return (
    <View style={{ flex: 1, backgroundColor: A.coral }}>
      <Stack.Screen options={{ headerShown: false }} />
      <CoralBackdrop />
      <View style={{ flex: 1, paddingTop: insets.top + 14, paddingHorizontal: 24 }}>
        <Logo light />
        <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 18 }}>
          <HeroCollage scale={compact ? 0.82 : 1} />
          <Txt size={compact ? 28 : 34} weight="800" color="#fff" style={{ letterSpacing: -0.8, lineHeight: compact ? 34 : 40, marginTop: compact ? 22 : 32 }}>
            Everything you need, right around the corner.
          </Txt>
          <Txt size={16} color="rgba(255,255,255,0.88)" style={{ marginTop: 10, lineHeight: 22 }}>Shops, markets and trusted pros near you.</Txt>
        </View>
      </View>
      <View style={{ backgroundColor: A.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 24, paddingHorizontal: 24, paddingBottom: insets.bottom + 18, gap: 12 }}>
        <AuthButton title="Create an account" onPress={() => router.push('/register')} />
        <AuthButton kind="outline" title="I already have an account" onPress={() => router.push('/sign-in')} />
        <Txt size={12} color={A.muted} center style={{ marginTop: 4, lineHeight: 17 }}>By continuing you agree to Closebuy’s terms and privacy policy.</Txt>
      </View>
    </View>
  );
}

