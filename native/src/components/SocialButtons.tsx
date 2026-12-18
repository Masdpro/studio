import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Row, Txt } from '@/components/ui';
import { A } from '@/components/auth-ui';
import { api } from '@/lib/api';
import { finishGoogle, startGoogle } from '@/lib/google-auth';
import { GoogleCredential } from '../../modules/google-credential';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';

type Config = { google: string | null; apple: { webClientId: string | null } | null };

let configCache: Config | null = null;

export function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

/**
 * Google (Android) and Apple (iPhone) sign-in: one tap signs in, or creates a customer account. A new account
 * goes on to the "how will you use Closebuy" step; an existing one goes home. Each shows only once it is set up
 * on the server.
 */
export function useSocialSignIn({ onError, after }: { onError?: (message: string | null) => void; after?: (created: boolean) => string } = {}) {
  const { signInWithSocial, exchangeCode } = useSession();
  const [config, setConfig] = useState<Config | null>(configCache);
  const [appleOk, setAppleOk] = useState(false);
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);

  useEffect(() => {
    api<Config>('/api/auth/social-config').then((d) => { configCache = d; setConfig(d); }).catch(() => {});
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => {});
  }, []);

  const done = (created: boolean) => {
    const target = after?.(created) ?? (created ? '/get-started' : '/');
    // A brand-new account sets its PIN first, then carries on (no PIN screen popping up over the next step).
    router.replace((created ? `/pin-setup?next=${encodeURIComponent(target)}` : target) as never);
  };

  // Google signs in through the phone's browser on cbuyapp.com (see lib/google-auth).
  const withGoogle = async () => {
    if (!config?.google) return;
    onError?.(null);
    setBusy('google');
    try {
      if (GoogleCredential) {
        // Google's own account sheet, inside the app.
        const g = await GoogleCredential.signIn(config.google);
        if (!g) return; // closed the sheet
        const { created } = await signInWithSocial('google', g.idToken, g.name);
        return done(created);
      }
      // Only for an older app build without the in-app sheet.
      const got = await startGoogle();
      if (!got) return; // closed the browser
      const finishing = finishGoogle(got.code, exchangeCode);
      if (!finishing) return; // the /auth screen already finished it
      const { created } = await finishing;
      done(created);
    } catch (e: any) {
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

  const showGoogle = Platform.OS !== 'web' && !!config?.google;
  const showApple = Platform.OS === 'ios' && appleOk && !!config?.apple;
  return { withGoogle, withApple, busy, showGoogle, showApple };
}

/**
 * "Continue with Google" (Android) and "Continue with Apple" (iPhone) as full-width buttons, for the
 * create-account screen.
 */
export function SocialButtons(props: { onError?: (message: string | null) => void; after?: (created: boolean) => string }) {
  const c = useColors('shop');
  const { withGoogle, withApple, busy, showGoogle, showApple } = useSocialSignIn(props);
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
  const shows = (d: Config | null) => !!d && Platform.OS !== 'web' && (!!d.google || (Platform.OS === 'ios' && !!d.apple));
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


/** The Apple logo, in the text colour. */
export function AppleMark({ size = 18 }: { size?: number }) {
  return <AppleLogo size={size} color={A.text} />;
}

function AppleLogo({ size = 22, color = '#000' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path fill={color} d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </Svg>
  );
}

/**
 * Google and Apple as round logo buttons under the email sign-in, the way most big apps show them. Hidden
 * when neither is available on this phone.
 */
export function SocialIcons(props: { onError?: (message: string | null) => void; after?: (created: boolean) => string; label?: string }) {
  const { withGoogle, withApple, busy, showGoogle, showApple } = useSocialSignIn(props);
  if (!showGoogle && !showApple) return null;
  const circle = (key: 'google' | 'apple', name: string, icon: React.ReactNode, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={`Continue with ${name}`}
      disabled={!!busy}
      onPress={onPress}
      style={({ pressed }) => ({ width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: A.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed || (busy && busy !== key) ? 0.6 : 1 })}
    >
      {busy === key ? <ActivityIndicator color={A.text} /> : icon}
    </Pressable>
  );
  return (
    <View style={{ alignItems: 'center' }}>
      <Row gap={12} style={{ marginTop: 28, marginBottom: 20, alignSelf: 'stretch' }}>
        <View style={{ flex: 1, height: 1, backgroundColor: A.line }} />
        <Txt size={14} color={A.muted}>{props.label ?? 'or continue with'}</Txt>
        <View style={{ flex: 1, height: 1, backgroundColor: A.line }} />
      </Row>
      <Row gap={16}>
        {showGoogle ? circle('google', 'Google', <GoogleG size={24} />, withGoogle) : null}
        {showApple ? circle('apple', 'Apple', <AppleLogo size={26} color={A.text} />, withApple) : null}
      </Row>
    </View>
  );
}
