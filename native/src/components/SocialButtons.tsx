import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';

type Config = { google: string | null; apple: { webClientId: string | null } | null };

// The Google module is native-only (not in the web preview); load it only where it exists.
const google: typeof import('@react-native-google-signin/google-signin') | null =
  Platform.OS === 'web' ? null : (() => { try { return require('@react-native-google-signin/google-signin'); } catch { return null; } })();

let configCache: Config | null = null;

function GoogleG() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

/**
 * "Continue with Google" (Android) and "Continue with Apple" (iPhone): one tap signs in, or creates a customer
 * account. A new account goes on to the delivery-location step; an existing one goes home. Each button shows
 * only once it is set up on the server.
 */
export function SocialButtons({ onError, after }: { onError?: (message: string | null) => void; after?: (created: boolean) => string }) {
  const c = useColors('shop');
  const { signInWithSocial } = useSession();
  const [config, setConfig] = useState<Config | null>(configCache);
  const [appleOk, setAppleOk] = useState(false);
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);

  useEffect(() => {
    api<Config>('/api/auth/social-config').then((d) => { configCache = d; setConfig(d); }).catch(() => {});
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => {});
  }, []);

  const done = (created: boolean) => router.replace((after?.(created) ?? (created ? '/setup' : '/')) as never);

  const withGoogle = async () => {
    if (!google || !config?.google) return;
    onError?.(null);
    setBusy('google');
    try {
      google.GoogleSignin.configure({ webClientId: config.google });
      await google.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      // Show the account chooser every time, rather than reusing the last account silently.
      await google.GoogleSignin.signOut().catch(() => {});
      const res = await google.GoogleSignin.signIn();
      if (!google.isSuccessResponse(res)) return; // closed the chooser
      const idToken = res.data.idToken;
      if (!idToken) throw new Error('Google did not return a sign-in token. Try again.');
      const { created } = await signInWithSocial('google', idToken, res.data.user.name);
      done(created);
    } catch (e: any) {
      if (google.isErrorWithCode(e) && (e.code === google.statusCodes.SIGN_IN_CANCELLED || e.code === google.statusCodes.IN_PROGRESS)) return;
      onError?.(e?.message || 'Google sign-in did not finish. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const withApple = async () => {
    onError?.(null);
    setBusy('apple');
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!cred.identityToken) throw new Error('Apple did not return a sign-in token. Try again.');
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ');
      const { created } = await signInWithSocial('apple', cred.identityToken, name || null);
      done(created);
    } catch (e: any) {
      if (e?.code === 'ERR_REQUEST_CANCELED') return;
      onError?.(e?.message || 'Apple sign-in did not finish. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const showGoogle = !!google && !!config?.google && Platform.OS === 'android';
  const showApple = Platform.OS === 'ios' && appleOk && !!config?.apple;
  if (!showGoogle && !showApple) return null;

  const btn = (key: 'google', label: string, icon: React.ReactNode, dark: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      disabled={!!busy}
      onPress={onPress}
      style={({ pressed }) => ({ height: 52, borderRadius: 26, borderWidth: dark ? 0 : 1, borderColor: c.border, backgroundColor: dark ? '#000' : '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed || (busy && busy !== key) ? 0.7 : 1 })}
    >
      {busy === key ? <ActivityIndicator color={dark ? '#fff' : c.text} /> : (
        <Row gap={10}>
          {icon}
          <Txt weight="700" size={15} color={dark ? '#fff' : '#1f1f1f'}>{label}</Txt>
        </Row>
      )}
    </Pressable>
  );

  return (
    <View style={{ gap: 10, marginBottom: 6 }}>
      {showGoogle ? btn('google', 'Continue with Google', <GoogleG />, false, withGoogle) : null}
      {showApple ? (
        // Apple's own button, as App Review expects.
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={26}
          style={{ height: 52, width: '100%', opacity: busy ? 0.7 : 1 }}
          onPress={() => { if (!busy) void withApple(); }}
        />
      ) : null}
    </View>
  );
}

/** "or use your email" between the Google/Apple buttons and the email form (hidden when there are no buttons). */
export function OrEmail() {
  const c = useColors('shop');
  const shows = (d: Config | null) => !!d && ((Platform.OS === 'android' && !!google && !!d.google) || (Platform.OS === 'ios' && !!d.apple));
  const [show, setShow] = useState(shows(configCache));
  useEffect(() => {
    api<Config>('/api/auth/social-config').then((d) => { configCache = d; setShow(shows(d)); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!show) return null;
  return (
    <Row gap={10} style={{ marginVertical: 14 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
      <Txt size={12} muted weight="600">OR USE YOUR EMAIL</Txt>
      <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
    </Row>
  );
}
