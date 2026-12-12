import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform, View } from 'react-native';
import { confirmGoogle } from '@/lib/google-auth';
import { GoogleCredential } from '../../modules/google-credential';
import { Button, Card, Field, Loading, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { rules } from '@/lib/field-rules';
import { useFieldChecks } from '@/lib/use-field-checks';

const DELETE_RULES = { typed: (v: string) => (v.trim().toUpperCase() === 'DELETE' ? null : 'Type DELETE to confirm.'), password: (v: string) => (v ? null : 'Enter your password.') };
const DELETE_RULES_NO_PASSWORD = { typed: DELETE_RULES.typed, password: () => null };

export default function DeleteAccount() {
  const { c } = useSide();
  const { signOut } = useSession();
  const q = useGet<{ blockers: string[]; needsPassword?: boolean }>(['delete-blockers'], '/api/account/delete');
  // Accounts made with Google/Apple and no password confirm with Google (or Apple on iPhone) instead.
  const needsPassword = q.data?.needsPassword !== false;
  const [proof, setProof] = useState<{ googleIdToken?: string; confirmCode?: string; verifier?: string; appleIdToken?: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [appleOk, setAppleOk] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => {});
  }, []);

  const withGoogle = async () => {
    setErr(null);
    setConfirming(true);
    try {
      if (GoogleCredential) {
        // Google's own account sheet, inside the app.
        const cfg = await api<{ google: string | null }>('/api/auth/social-config');
        if (!cfg.google) throw new Error('Google confirmation isn’t available right now.');
        const g = await GoogleCredential.signIn(cfg.google);
        if (g) setProof({ googleIdToken: g.idToken });
        return;
      }
      const r = await confirmGoogle();
      if (r) setProof(r);
    } catch (e: any) {
      setErr(e?.message || 'Google didn’t confirm. Try again.');
    } finally {
      setConfirming(false);
    }
  };
  const withApple = async () => {
    setErr(null);
    try {
      const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      if (cred.identityToken) setProof({ appleIdToken: cred.identityToken });
    } catch (e: any) {
      if (e?.code !== 'ERR_REQUEST_CANCELED') setErr(e?.message || 'Apple didn’t confirm. Try again.');
    }
  };
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const checks = useFieldChecks<'typed' | 'password'>(needsPassword ? DELETE_RULES : DELETE_RULES_NO_PASSWORD);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const blockers = reasons.length ? reasons : q.data?.blockers ?? [];

  const del = async () => {
    if (!checks.validateAll({ typed, password })) return;
    setErr(null);
    setBusy(true);
    try {
      await api('/api/account/delete', { body: needsPassword ? { password } : { ...proof } });
      await signOut();
      router.dismissAll();
      router.replace('/');
    } catch (e: any) {
      setErr(e.message);
      if (Array.isArray(e.data?.reasons)) setReasons(e.data.reasons);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: 'Delete account' }} />
      <Txt weight="700" size={18}>This can’t be undone</Txt>
      <Txt muted style={{ marginTop: 8 }}>
        Your name, email, phone, addresses, bank account, ID documents and notifications are wiped, and you can’t sign in again. Records of past orders, bookings and payments are kept without your details, as the law requires.
      </Txt>
      {q.isLoading ? <Loading /> : null}
      {blockers.length ? (
        <Card style={{ marginTop: 16, borderColor: c.danger }}>
          <Txt weight="700" style={{ marginBottom: 6 }}>Finish these first</Txt>
          {blockers.map((b) => <Txt key={b} size={14} style={{ marginBottom: 4 }}>• {b}</Txt>)}
        </Card>
      ) : q.data ? (
        <View style={{ marginTop: 16 }}>
          <Field label="Type DELETE to confirm" {...checks.input('typed', typed, setTyped)}  autoCapitalize="characters" />
          {needsPassword ? <Field label="Your password" {...checks.input('password', password, setPassword)}  secureTextEntry /> : proof ? (
            <Txt weight="600" color={c.success ?? c.primary} style={{ marginBottom: 12 }}>✓ Confirmed — it’s you</Txt>
          ) : (
            <View style={{ marginBottom: 12 }}>
              <Txt muted size={14} style={{ marginBottom: 8 }}>You sign in with Google, so confirm it’s you with the same Google account first.</Txt>
              <Button kind="secondary" title="Confirm with Google" onPress={withGoogle} loading={confirming} />
              {Platform.OS === 'ios' && appleOk ? (
                <View style={{ marginTop: 8 }}><Button kind="secondary" title="Confirm with Apple" onPress={withApple} /></View>
              ) : null}
            </View>
          )}
          {err ? <Txt color={c.danger} style={{ marginBottom: 10 }}>{err}</Txt> : null}
          <Button kind="danger" title="Delete my account" onPress={del} loading={busy} disabled={typed.trim().toUpperCase() !== 'DELETE' || (needsPassword ? !password : !proof)} />
        </View>
      ) : null}
    </Screen>
  );
}
