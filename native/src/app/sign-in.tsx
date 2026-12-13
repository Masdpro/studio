import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { A, AuthButton, AuthInput, AuthPage, AuthTitle, Avatar } from '@/components/auth-ui';
import { GoogleG, SocialIcons, useSocialSignIn } from '@/components/SocialButtons';
import { Txt } from '@/components/ui';
import { api, API_URL } from '@/lib/api';
import { initials, knownAccounts, type KnownAccount } from '@/lib/known-accounts';
import { useSession } from '@/lib/session';
import { rules } from '@/lib/field-rules';

type Found = { exists: false } | { exists: true; hasPassword: boolean };

/**
 * Email-first sign-in, as Google, Microsoft and most big apps do it: the email, then — once we know an
 * account uses it — the password (or "Continue with Google" for an account with no password). Google and
 * Apple sit underneath as logo buttons. Opened with ?email= (an account on this phone) it starts at the password.
 */
export default function SignIn() {
  const { signIn } = useSession();
  const { email: given } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(given ?? '');
  const [found, setFound] = useState<Found | null>(null);
  const [known, setKnown] = useState<KnownAccount | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const social = useSocialSignIn({ onError: setError });

  // Opened for a known email (Forgot PIN, or an account on this phone): go straight to its next step.
  useEffect(() => {
    if (given) void lookUp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (given) knownAccounts().then((l) => setKnown(l.find((a) => a.email === given.toLowerCase()) ?? null));
  }, [given]);

  const lookUp = async () => {
    const bad = rules.email(email);
    if (bad) return setError(bad);
    setError(null);
    setBusy(true);
    try {
      setFound(await api<Found>('/api/auth/lookup', { body: { email: email.trim() } }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!password) return setError('Enter your password.');
    setError(null);
    setBusy(true);
    try {
      await signIn(email, password);
      if (router.canGoBack()) router.dismissAll();
      router.replace('/');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = () => {
    setFound(null);
    setPassword('');
    setError(null);
    setKnown(null);
  };
  const forgot = () => WebBrowser.openBrowserAsync(`${API_URL}/auth/forgot-password`);
  const clean = email.trim().toLowerCase();

  // The confirmed email, with a way back to change it.
  const chip = (
    <Pressable accessibilityRole="button" accessibilityLabel="Change email" onPress={changeEmail} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10, paddingLeft: 6, paddingRight: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: A.line, marginTop: -12, marginBottom: 22 }}>
      <Avatar text={initials({ name: known?.name ?? '', email: clean })} size={28} />
      <Txt size={14} weight="600" color={A.text} numberOfLines={1} style={{ maxWidth: 220 }}>{clean}</Txt>
      <Txt size={14} weight="700" color={A.coralDeep}>Change</Txt>
    </Pressable>
  );

  const newHere = (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
      <Txt size={15} color={A.muted}>New to Closebuy?</Txt>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/register')}>
        <Txt size={15} weight="700" color={A.text}>Create an account</Txt>
      </Pressable>
    </View>
  );

  let body;
  if (!found) {
    body = (
      <>
        <AuthTitle title="What’s your email?" sub="Sign in or we’ll help you create an account." />
        <AuthInput placeholder="Email address" value={email} onChangeText={(v) => { setEmail(v); setError(null); }} error={error} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoFocus returnKeyType="next" onSubmitEditing={lookUp} />
        <View style={{ marginTop: 8 }}>
          <AuthButton title="Continue" onPress={lookUp} loading={busy} disabled={!email.trim()} />
        </View>
        <SocialIcons onError={setError} label="or" />
      </>
    );
  } else if (found.exists && found.hasPassword) {
    body = (
      <>
        <AuthTitle title={known?.name ? `Welcome back, ${known.name.split(' ')[0]}` : 'Enter your password'} />
        {chip}
        <AuthInput placeholder="Password" value={password} onChangeText={(v) => { setPassword(v); setError(null); }} error={error} secureTextEntry autoFocus autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
        <Pressable accessibilityRole="button" onPress={forgot} style={{ alignSelf: 'flex-end', paddingVertical: 6, marginBottom: 14 }}>
          <Txt size={14} weight="700" color={A.coralDeep}>Forgot password?</Txt>
        </Pressable>
        <AuthButton title="Sign in" onPress={submit} loading={busy} disabled={!password} />
      </>
    );
  } else if (found.exists) {
    body = (
      <>
        <AuthTitle title="Continue with Google" sub="This account was created with Google, so it signs in with Google." />
        {chip}
        {error ? <Txt size={14} color={A.danger} style={{ marginBottom: 12 }}>{error}</Txt> : null}
        {social.showGoogle ? <AuthButton kind="outline" title="Continue with Google" icon={<GoogleG size={20} />} onPress={social.withGoogle} loading={social.busy === 'google'} /> : null}
        <Pressable accessibilityRole="button" onPress={forgot} style={{ paddingVertical: 16 }}>
          <Txt center size={14} weight="600" color={A.muted}>Want a password too? <Txt size={14} weight="700" color={A.coralDeep}>Set one</Txt></Txt>
        </Pressable>
      </>
    );
  } else {
    body = (
      <>
        <AuthTitle title="Let’s create your account" sub="No Closebuy account uses this email yet." />
        {chip}
        <AuthButton title="Create an account" onPress={() => router.replace({ pathname: '/register', params: { email: clean } })} />
      </>
    );
  }

  return (
    <AuthPage footer={newHere}>
      <Stack.Screen options={{ headerShown: false }} />
      {body}
    </AuthPage>
  );
}
