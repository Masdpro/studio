import { router } from 'expo-router';
import { CircleHelp, Fingerprint, ScanFace } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { A, AuthButton, AuthInput, PinBoxes, PinPad, WarmWash } from '@/components/auth-ui';
import { GoogleG, SocialIcons, useSocialSignIn } from '@/components/SocialButtons';
import { Txt } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { biometricInfo, biometricsOn, disableBiometrics, pinFromBiometrics } from '@/lib/biometrics';
import { forgetAccount, setAccountPin, type KnownAccount } from '@/lib/known-accounts';
import { useSession } from '@/lib/session';

export function Logo({ light }: { light?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <Image source={require('../../assets/logo-mark.png')} style={{ width: 18, height: 23 }} contentFit="contain" accessibilityLabel="Closebuy" />
      </View>
      <Txt size={18} weight="800" color={light ? '#fff' : A.coralDeep} style={{ letterSpacing: -0.3 }}>Closebuy</Txt>
    </View>
  );
}

/**
 * "Welcome back, Sola" — the PIN (with fingerprint / Face ID if on), or the password / Google when the
 * account has no PIN yet. Used on the first screen after signing out, and as the lock when the app opens.
 * `onDone` runs once signed in; `onSignOut` after "Not Sola? Sign out" (the account is off the phone).
 */
export function AccountUnlock({ account, onChange, onDone, onSignOut }: { account: KnownAccount; onChange: () => void; onDone: () => void; onSignOut?: () => Promise<void> | void }) {
  const { signIn, signInWithPin } = useSession();
  const insets = useSafeAreaInsets();
  const first = (account.name || account.email).split(' ')[0];
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState<string | null>(null); // label when fingerprint / Face ID is on for this account
  const social = useSocialSignIn({ onError: setError });
  const asked = useRef(false);

  const done = onDone;
  const usePin = async (p: string, fromBio = false) => {
    setBusy(true);
    setError(null);
    try {
      await signInWithPin(account.email, p);
      done();
    } catch (e: any) {
      setPin('');
      setError(e.message);
      // The PIN doesn't work on this phone any more (locked, or the password was reset): sign in fully.
      if (e?.data?.code === 'NO_PIN' || e?.data?.code === 'PIN_LOCKED') {
        await setAccountPin(account.email, false);
        await disableBiometrics(account.email);
        onChange();
      } else if (fromBio) await disableBiometrics(account.email); // the saved PIN is out of date (changed elsewhere)
    } finally {
      setBusy(false);
    }
  };
  const withBio = async () => {
    const p = await pinFromBiometrics(account.email).catch(() => null);
    if (p) await usePin(p, true);
  };

  useEffect(() => {
    if (!account.hasPin) return;
    (async () => {
      const [on, info] = await Promise.all([biometricsOn(account.email), biometricInfo()]);
      if (on && info.available) {
        setBio(info.label);
        // Ask for the fingerprint / face once when the screen opens, like banking apps do.
        if (!asked.current) {
          asked.current = true;
          void withBio();
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.email, account.hasPin]);

  const type = (d: string) => {
    if (busy) return;
    setError(null);
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) setTimeout(() => void usePin(next), 100);
  };

  const submitPassword = async () => {
    if (!password) return setError('Enter your password.');
    setBusy(true);
    setError(null);
    try {
      await signIn(account.email, password);
      done();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  // "Not Sola? Sign out": takes this account off the phone (it can sign in again any time).
  const signOutHere = async () => {
    await disableBiometrics(account.email);
    await forgetAccount(account.email);
    await onSignOut?.();
    onChange();
  };

  const { height } = useWindowDimensions();
  const compact = height < 760; // smaller phones: tighter spacing so nothing overlaps
  const BioIcon = bio && /face/i.test(bio) ? ScanFace : Fingerprint;
  const header = (
    <View style={{ alignItems: 'center' }}>
      <Txt size={compact ? 16 : 18} color={A.muted} center>Welcome back,</Txt>
      <Txt size={compact ? 26 : 30} weight="800" color="#8a3412" center style={{ marginTop: 2, letterSpacing: -0.5 }}>{first}</Txt>
    </View>
  );
  const footer = (
    <Pressable accessibilityRole="button" onPress={signOutHere} style={{ paddingVertical: 14 }}>
      <Txt center size={15} color={A.muted}>Not {first}? <Txt size={15} weight="700" color={A.coralDeep} style={{ textDecorationLine: 'underline' }}>Sign out</Txt></Txt>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: A.bg }}>
      <WarmWash />
      <View style={{ flex: 1, paddingTop: insets.top + 10, paddingBottom: insets.bottom + 4, paddingHorizontal: 24 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Logo />
        <Pressable accessibilityRole="button" accessibilityLabel="Help" hitSlop={8} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/contact`)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(22,18,15,0.05)', alignItems: 'center', justifyContent: 'center' }}>
          <CircleHelp size={24} color={A.text} />
        </Pressable>
      </View>
      {account.hasPin ? (
        <>
          <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 8 }}>
            {header}
            <Txt size={16} color={A.text} center style={{ marginTop: compact ? 16 : 26, marginBottom: compact ? 12 : 16 }}>Enter your Closebuy PIN to continue</Txt>
            <PinBoxes length={pin.length} error={!!error} compact={compact} />
            <View style={{ minHeight: 44, justifyContent: 'center' }}>
              {error ? <Txt size={14} color={A.danger} center>{error}</Txt> : (
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sign-in', params: { email: account.email, forgot: 'pin' } })} style={{ alignSelf: 'center', paddingVertical: 8 }}>
                  <Txt size={14} weight="700" color={A.coralDeep}>Forgot PIN?</Txt>
                </Pressable>
              )}
            </View>
          </View>
          <PinPad
            compact={compact}
            onDigit={type}
            onDelete={() => setPin((p) => p.slice(0, -1))}
            disabled={busy}
            left={bio ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Use ${bio}`} onPress={withBio} hitSlop={8}>
                <BioIcon size={30} color={A.coralDeep} />
              </Pressable>
            ) : null}
          />
          {footer}
        </>
      ) : (
        <>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            {header}
            <View style={{ marginTop: 28 }}>
              {account.method === 'password' ? (
                <>
                  <AuthInput placeholder="Password" value={password} onChangeText={(v) => { setPassword(v); setError(null); }} error={error} secureTextEntry autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submitPassword} />
                  <AuthButton title="Sign in" onPress={submitPassword} loading={busy} disabled={!password} />
                  <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sign-in', params: { email: account.email, forgot: 'password' } })} style={{ paddingVertical: 14 }}>
                    <Txt center size={14} weight="700" color={A.coralDeep}>Forgot password?</Txt>
                  </Pressable>
                  <SocialIcons onError={setError} label="or" />
                </>
              ) : (
                <>
                  {error ? <Txt size={14} color={A.danger} center style={{ marginBottom: 12 }}>{error}</Txt> : null}
                  <AuthButton kind="outline" title="Continue with Google" icon={<GoogleG size={20} />} onPress={social.withGoogle} loading={social.busy === 'google'} />
                </>
              )}
            </View>
          </View>
          {footer}
        </>
      )}
      </View>
    </View>
  );
}
