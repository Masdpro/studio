import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fingerprint, ScanFace, ShieldCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { A, AuthButton, PinBoxes, PinPad, WarmWash } from '@/components/auth-ui';
import { biometricInfo, biometricsOn, enableBiometrics } from '@/lib/biometrics';
import { Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { deviceKey } from '@/lib/device-key';
import { knownAccounts, setAccountPin } from '@/lib/known-accounts';
import { useSession } from '@/lib/session';

/** Matches the server's rule: 4 digits that nobody would guess first. */
function weak(pin: string) {
  return /^(\d)\1{3}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin);
}

/**
 * Create or change the 4-digit PIN for signing in on this phone.
 * - No PIN yet (shown once after a full sign-in, or Account → Create sign-in PIN): type it, type it again, done.
 * - Already has one (Account → Change PIN): enter the current PIN first, then the new one twice.
 * - mode=bio (turning on fingerprint / Face ID): enter the current PIN once and that's it.
 */
export default function PinSetup() {
  const { user, clearPinPrompt, signOut } = useSession();
  // `next`: where sign-up carries on after the PIN (set it or skip it).
  const { mode, next } = useLocalSearchParams<{ mode?: string; next?: string }>();
  // null while we look; then whether the account already has a PIN (so we ask for it first).
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height < 760;
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  // After the PIN: offer fingerprint / Face ID if the phone has it.
  const [bio, setBio] = useState<{ pin: string; label: string } | null>(null);

  useEffect(() => () => clearPinPrompt(), [clearPinPrompt]);
  useEffect(() => {
    if (!user) return setHasPin(false);
    let live = true;
    knownAccounts().then((all) => {
      const known = !!all.find((a) => a.email === user.email.toLowerCase())?.hasPin;
      if (live) setHasPin(known);
    });
    // The server has the final say (the PIN may have been set on another phone or the website).
    deviceKey()
      .then((k) => api<{ hasPin: boolean }>('/api/mobile/pin/status', { body: { deviceKey: k } }))
      .then(({ hasPin: h }) => { if (live) setHasPin(h); void setAccountPin(user.email, h); })
      .catch(() => {});
    return () => { live = false; };
  }, [user]);
  const askCurrent = !!hasPin && current === null;
  const close = () => (next ? router.replace(next as never) : router.canGoBack() ? router.back() : router.replace('/'));

  const save = async (p: string) => {
    setBusy(true);
    try {
      await api('/api/mobile/pin', { body: { deviceKey: await deviceKey(), pin: p, ...(current ? { currentPin: current } : {}) } });
      if (user) await setAccountPin(user.email, true);
      setDone(true);
      // A changed PIN: keep fingerprint / Face ID working with the new one.
      if (user && (await biometricsOn(user.email))) {
        await enableBiometrics(user.email, p);
        return void setTimeout(close, 900);
      }
      const b = await biometricInfo();
      if (b.available && user) setTimeout(() => setBio({ pin: p, label: b.label }), 700);
      else setTimeout(close, 900);
    } catch (e: any) {
      setError(e.message);
      setFirst(null);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const checkCurrent = async (p: string) => {
    setBusy(true);
    try {
      await api('/api/mobile/pin/check', { body: { pin: p } });
      if (mode === 'bio' && user) {
        await enableBiometrics(user.email, p);
        setDone(true);
        return void setTimeout(close, 700);
      }
      setCurrent(p);
      setPin('');
    } catch (e: any) {
      setError(e.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const forgotPin = async () => {
    const email = user?.email;
    await signOut();
    router.replace({ pathname: '/sign-in', params: email ? { email, forgot: 'pin' } : {} });
  };

  const type = (d: string) => {
    if (busy || done || hasPin === null) return;
    setError(null);
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length < 4) return;
    setTimeout(() => {
      if (askCurrent) return void checkCurrent(next);
      if (!first) {
        if (next === current) {
          setError('That’s your current PIN. Pick a new one.');
          setPin('');
          return;
        }
        if (weak(next)) {
          setError('That PIN is too easy to guess. Try another.');
          setPin('');
          return;
        }
        setFirst(next);
        setPin('');
      } else if (next !== first) {
        setError('Those PINs didn’t match. Start again.');
        setFirst(null);
        setPin('');
      } else void save(next);
    }, 120);
  };

  const changing = !!hasPin;
  const title = done
    ? mode === 'bio' && changing ? 'All set' : changing ? 'PIN changed' : 'PIN set'
    : askCurrent ? 'Enter your current PIN'
    : first ? (changing ? 'Confirm your new PIN' : 'Confirm your PIN')
    : changing ? 'Create a new PIN' : 'Create a 4-digit PIN';
  const subtitle = done
    ? mode === 'bio' && changing ? 'You can now sign in with your fingerprint or face.' : 'Next time, just enter your PIN.'
    : askCurrent ? (mode === 'bio' ? 'We need it to turn this on.' : 'To keep your account safe.')
    : first ? 'Enter the same 4 digits again.'
    : changing ? 'Pick 4 digits you haven’t used before.' : 'Use it to sign in quickly on this phone.';

  if (bio) {
    const Icon = /face/i.test(bio.label) ? ScanFace : Fingerprint;
    return (
      <View style={{ flex: 1, backgroundColor: A.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: '#fff1ea', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={48} color={A.coralDeep} />
          </View>
          <Txt size={26} weight="800" color={A.text} center style={{ marginTop: 20, letterSpacing: -0.4 }}>Sign in with {bio.label}?</Txt>
          <Txt size={15} color={A.muted} center style={{ marginTop: 8, lineHeight: 21, maxWidth: 300 }}>Faster than typing your PIN. You can turn it off any time in Account.</Txt>
        </View>
        <View style={{ gap: 12 }}>
          <AuthButton title={`Use ${bio.label}`} onPress={async () => { if (user) await enableBiometrics(user.email, bio.pin); close(); }} />
          <AuthButton kind="outline" title="Not now" onPress={close} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: A.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <WarmWash />
      <View style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 }}>
      <View style={{ alignItems: 'flex-end', height: 40 }}>
        {done ? null : (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={close} style={{ padding: 8 }}>
            <Txt size={15} weight="700" color={A.muted}>{hasPin ? 'Cancel' : 'Not now'}</Txt>
          </Pressable>
        )}
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: done ? '#e6f6ec' : '#fff1ea', alignItems: 'center', justifyContent: 'center' }}>
          <ShieldCheck size={30} color={done ? '#2f9e5b' : A.coralDeep} />
        </View>
        <Txt size={26} weight="800" color={A.text} center style={{ marginTop: 16, letterSpacing: -0.4 }}>
          {title}
        </Txt>
        <Txt size={15} color={A.muted} center style={{ marginTop: 8, marginBottom: 24, lineHeight: 21, maxWidth: 300 }}>
          {subtitle}
        </Txt>
        <PinBoxes length={done ? 4 : pin.length} error={!!error} compact={compact} />
        <View style={{ minHeight: 44, justifyContent: 'center' }}>
          {error ? <Txt size={14} color={A.danger} center>{error}</Txt> : askCurrent && !done ? (
            <Pressable accessibilityRole="button" onPress={() => void forgotPin()} style={{ alignSelf: 'center', paddingVertical: 8 }}>
              <Txt size={14} weight="700" color={A.coralDeep}>Forgot your PIN?</Txt>
            </Pressable>
          ) : null}
        </View>
      </View>
      <PinPad compact={compact} onDigit={type} onDelete={() => setPin((p) => p.slice(0, -1))} disabled={busy || done || hasPin === null} />
      </View>
    </View>
  );
}
