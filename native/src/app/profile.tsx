import { router, Stack } from 'expo-router';
import { BadgeCheck, Mail, MapPin, Pencil, Phone, User, Wallet as WalletIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, ErrorNote, Field, Loading, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { naira, radius } from '@/lib/theme';
import { rules } from '@/lib/field-rules';
import { useFieldChecks } from '@/lib/use-field-checks';

const DETAIL_RULES = { name: rules.personName, address: rules.optional(rules.streetAddress) };
const PASSWORD_RULES = { current: (v: string) => (v ? null : 'Enter your current password.'), next: rules.newPassword };
const NEW_PASSWORD_RULES = { current: () => null, next: rules.newPassword };

type Profile = { name: string; email: string; phone: string; phoneVerified: boolean; address: string; hasPassword?: boolean };

export default function ProfileScreen() {
  const { c } = useSide();
  const { refresh, has } = useSession();
  const wallet = useGet<{ wallet: { balance: number } }>(['wallet'], has('admin') ? null : '/api/wallet');
  const q = useGet<{ profile?: Profile } & Partial<Profile>>(['profile'], '/api/account/profile');
  const p: Profile | undefined = (q.data?.profile ?? (q.data as Profile | undefined)) || undefined;
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'details' | 'password'>('view');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const details = useFieldChecks<'name' | 'address'>(DETAIL_RULES);
  // Google sign-up accounts have no password yet: they set one without a current password.
  const noPassword = p?.hasPassword === false;
  const pw = useFieldChecks<'current' | 'next'>(noPassword ? NEW_PASSWORD_RULES : PASSWORD_RULES);
  useEffect(() => {
    if (p) {
      setName(p.name);
      setAddress(p.address);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const save = async (what: 'details' | 'password') => {
    setErr(null);
    setMsg(null);
    if (what === 'details' ? !details.validateAll({ name, address }) : !pw.validateAll({ current, next })) return;
    if (what === 'password' && !noPassword && current === next) return setErr('The new password must be different from your current one.');
    setBusy(what);
    try {
      await api('/api/account/profile', { method: 'PATCH', body: what === 'details' ? { name, address } : noPassword ? { newPassword: next } : { currentPassword: current, newPassword: next } });
      setMsg(what === 'details' ? 'Profile updated.' : noPassword ? 'Password set. You can now also sign in with your email and password.' : 'Password changed.');
      setMode('view');
      q.refetch();
      setCurrent('');
      setNext('');
      refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };

  const initials = (p?.name || p?.email || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const row = (ic: ReactNode, label: string, value: ReactNode) => (
    <Row gap={14} style={{ padding: 12, borderRadius: radius.md, backgroundColor: c.soft }}>
      <View>{ic}</View>
      <View style={{ flex: 1 }}>
        <Txt size={12} muted>{label}</Txt>
        {typeof value === 'string' ? <Txt weight="600">{value}</Txt> : value}
      </View>
    </Row>
  );
  const pi = (I: typeof User) => <I color={c.primary} size={20} />;
  const startEdit = (m: 'details' | 'password') => {
    setMsg(null);
    setErr(null);
    if (p) { setName(p.name); setAddress(p.address); }
    setCurrent('');
    setNext('');
    setMode(m);
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: 'Profile' }} />
      {q.isLoading ? <Loading /> : null}
      {p ? (
        <Card style={{ gap: 12, paddingTop: 22 }}>
          {/* Laid out like the profile on the website. */}
          <View style={{ alignItems: 'center', gap: 8 }}>
            <View style={{ width: 88, height: 88, borderRadius: 44, borderWidth: 2, borderColor: c.primary, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Txt size={30} weight="800">{initials}</Txt>
            </View>
            <Txt size={24} weight="800" center style={{ letterSpacing: -0.4 }}>{p.name || 'Your profile'}</Txt>
          </View>
          {!has('admin') ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/wallet')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: c.primarySoft, opacity: pressed ? 0.85 : 1 })}>
              <WalletIcon color={c.primary} size={22} />
              <View style={{ flex: 1 }}>
                <Txt size={12} muted>Wallet balance</Txt>
                <Txt size={20} weight="800">{wallet.data ? naira(wallet.data.wallet.balance) : '…'}</Txt>
              </View>
              <Txt weight="700" color={c.primary}>Open</Txt>
            </Pressable>
          ) : null}
          {mode === 'details' ? (
            <View>
              <Field label="Full name" value={name} onChangeText={(v) => { setName(v); details.changed('name', v); }} onBlur={() => details.blur('name', name)} error={details.error('name')} autoComplete="name" />
              <Field label="Address" value={address} onChangeText={(v) => { setAddress(v); details.changed('address', v); }} onBlur={() => details.blur('address', address)} error={details.error('address')} multiline style={{ minHeight: 60 }} placeholder="House number, street, city" hint="Used as your default delivery address" />
              <Row gap={10}>
                <Button kind="secondary" title="Cancel" onPress={() => setMode('view')} style={{ flex: 1 }} />
                <Button title="Save changes" onPress={() => save('details')} loading={busy === 'details'} disabled={details.hasErrors} style={{ flex: 1 }} />
              </Row>
            </View>
          ) : (
            <>
              {row(pi(User), 'Name', p.name || '—')}
              {row(pi(Mail), 'Email', p.email)}
              {row(pi(MapPin), 'Address', p.address ? p.address : <Txt muted>Not added yet</Txt>)}
            </>
          )}
          {row(
            pi(Phone),
            'Phone',
            p.phone ? (
              <Row gap={6}>
                <Txt weight="600">{p.phone}</Txt>
                {p.phoneVerified ? <BadgeCheck color={c.success} size={16} accessibilityLabel="Verified" /> : <Txt size={12} color="#d97706">Not verified</Txt>}
              </Row>
            ) : <Txt muted>Not added yet</Txt>,
          )}
          {mode === 'password' ? (
            <View>
              {noPassword ? <Txt size={13} muted style={{ marginBottom: 10 }}>You sign in with Google. Set a password if you’d also like to sign in with your email.</Txt> : null}
              {noPassword ? null : <Field label="Current password" value={current} onChangeText={(v) => { setCurrent(v); pw.changed('current', v); }} onBlur={() => pw.blur('current', current)} error={pw.error('current')} secureTextEntry autoComplete="current-password" />}
              <Field label="New password" value={next} onChangeText={(v) => { setNext(v); pw.changed('next', v); }} onBlur={() => pw.blur('next', next)} error={pw.error('next')} secureTextEntry hint="At least 8 characters" autoComplete="new-password" />
              <Row gap={10}>
                <Button kind="secondary" title="Cancel" onPress={() => setMode('view')} style={{ flex: 1 }} />
                <Button title={noPassword ? 'Set password' : 'Change password'} onPress={() => save('password')} loading={busy === 'password'} disabled={pw.hasErrors} style={{ flex: 1 }} />
              </Row>
            </View>
          ) : null}
          {mode === 'view' ? (
            <Row gap={10} style={{ marginTop: 4 }}>
              <Button kind="secondary" small title={noPassword ? 'Set a password' : 'Change password'} onPress={() => startEdit('password')} style={{ flex: 1 }} />
              <Button small title="Edit profile" icon={<Pencil color={c.onPrimary} size={16} />} onPress={() => startEdit('details')} style={{ flex: 1 }} />
            </Row>
          ) : null}
        </Card>
      ) : null}
      {msg ? <Txt color={c.success} style={{ marginTop: 12 }}>{msg}</Txt> : null}
      <ErrorNote error={err ? new Error(err) : q.error} />
    </Screen>
  );
}
