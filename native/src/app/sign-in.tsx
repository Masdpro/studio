import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { A, AuthButton, AuthInput, AuthPage, AuthTitle } from '@/components/auth-ui';
import { GoogleG, SocialIcons, useSocialSignIn } from '@/components/SocialButtons';
import { Txt } from '@/components/ui';
import { api, API_URL } from '@/lib/api';
import { knownAccounts, type KnownAccount } from '@/lib/known-accounts';
import { useSession } from '@/lib/session';
import { rules } from '@/lib/field-rules';

type Found = { exists: false } | { exists: true; hasPassword: boolean };

/**
 * Email-first sign-in on one screen: type the email and tap Continue; once we know an account uses it, the
 * password box opens right below the email (or "Continue with Google" for an account with no password).
 * Google and Apple sit underneath as logo buttons. Opened with ?email= it fills the email and opens the password.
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

  const forgot = () => WebBrowser.openBrowserAsync(`${API_URL}/auth/forgot-password`);
  const clean = email.trim().toLowerCase();
  // Editing the email starts over: the password box (or the Google / new-account note) goes away.
  const editEmail = (v: string) => {
    setEmail(v);
    setError(null);
    if (found) {
      setFound(null);
      setPassword('');
      setKnown(null);
    }
  };
  const withPassword = !!found && found.exists && found.hasPassword;

  const newHere = (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
      <Txt size={15} color={A.muted}>New to Closebuy?</Txt>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/register')}>
        <Txt size={15} weight="700" color={A.text}>Create an account</Txt>
      </Pressable>
    </View>
  );

  // One screen: the email box stays put and the next step opens right underneath it.
  let next;
  if (!found) {
    next = (
      <View style={{ marginTop: 8 }}>
        <AuthButton title="Continue" onPress={lookUp} loading={busy} disabled={!email.trim()} />
      </View>
    );
  } else if (withPassword) {
    next = (
      <>
        <AuthInput placeholder="Password" value={password} onChangeText={(v) => { setPassword(v); setError(null); }} error={error} secureTextEntry autoFocus autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
        <Pressable accessibilityRole="button" onPress={forgot} style={{ alignSelf: 'flex-end', paddingVertical: 6, marginBottom: 14 }}>
          <Txt size={14} weight="700" color={A.coralDeep}>Forgot password?</Txt>
        </Pressable>
        <AuthButton title="Sign in" onPress={submit} loading={busy} disabled={!password} />
      </>
    );
  } else if (found.exists) {
    next = (
      <>
        <Txt size={14} color={A.muted} style={{ marginBottom: 12, lineHeight: 20 }}>This account was created with Google, so it signs in with Google.</Txt>
        {error ? <Txt size={14} color={A.danger} style={{ marginBottom: 12 }}>{error}</Txt> : null}
        {social.showGoogle ? <AuthButton kind="outline" title="Continue with Google" icon={<GoogleG size={20} />} onPress={social.withGoogle} loading={social.busy === 'google'} /> : null}
        <Pressable accessibilityRole="button" onPress={forgot} style={{ paddingVertical: 16 }}>
          <Txt center size={14} weight="600" color={A.muted}>Want a password too? <Txt size={14} weight="700" color={A.coralDeep}>Set one</Txt></Txt>
        </Pressable>
      </>
    );
  } else {
    next = (
      <>
        <Txt size={14} color={A.muted} style={{ marginBottom: 12, lineHeight: 20 }}>No Closebuy account uses this email yet.</Txt>
        <AuthButton title="Create an account" onPress={() => router.replace({ pathname: '/register', params: { email: clean } })} />
      </>
    );
  }

  const body = (
    <>
      <AuthTitle title={known?.name ? `Welcome back, ${known.name.split(' ')[0]}` : 'Sign in'} sub="Enter your email to continue." />
      <AuthInput placeholder="Email address" value={email} onChangeText={editEmail} error={found ? null : error} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoFocus={!given} returnKeyType="next" onSubmitEditing={lookUp} />
      {next}
      {withPassword || !found ? <SocialIcons onError={setError} label="or" /> : null}
    </>
  );

  return (
    <AuthPage footer={newHere}>
      <Stack.Screen options={{ headerShown: false }} />
      {body}
    </AuthPage>
  );
}
