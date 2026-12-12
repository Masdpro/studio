import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { finishGoogle, takeConfirm } from '@/lib/google-auth';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';

/**
 * closebuy://auth — where the browser sign-in (Google) lands if Android delivers it as a link rather than
 * to the waiting sign-in button. Finishes the sign-in if it is still pending, then moves on.
 */
export default function AuthReturn() {
  const c = useColors('shop');
  // A ?confirm= link (Google confirmation before deleting) is read by the waiting screen, never signs in.
  const { code, confirm } = useLocalSearchParams<{ code?: string; confirm?: string }>();
  const { exchangeCode, user } = useSession();
  useEffect(() => {
    if (confirm) takeConfirm(confirm);
    const finishing = code ? finishGoogle(code, exchangeCode) : null;
    if (!finishing) {
      // Already handled by the sign-in button (or nothing to do): go back where we were.
      const t = setTimeout(() => (router.canGoBack() ? router.back() : router.replace(user ? '/' : '/welcome')), 400);
      return () => clearTimeout(t);
    }
    finishing.then(({ created }) => router.replace(created ? '/get-started' : '/')).catch(() => router.replace('/sign-in'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ActivityIndicator color={c.primary} />
    </View>
  );
}
