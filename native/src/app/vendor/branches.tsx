import { router, Stack, useFocusEffect } from 'expo-router';
import { Clock, KeyRound, MapPin, Pencil, Phone, Plus, Trash2, UserPlus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, ErrorNote, Field, Img, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { confirmAsk, tell } from '@/lib/confirm';
import { rules } from '@/lib/field-rules';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { palettes } from '@/lib/theme';
import type { Branch } from '@/lib/types';

export type BranchWithLogin = Branch & { accountEmail?: string };
export type BranchesData = { branches: BranchWithLogin[]; markets: { id: string; name: string }[]; tags: string[] };

/** The shop's other locations. Products are shared by every branch; customers choose where to collect from. */
export default function Branches() {
  const c = useColors('shop');
  const q = useGet<BranchesData>(['vendor-branches'], '/api/vendor/branches');
  const profile = useGet<{ vendor: { businessName?: string; streetAddress?: string; city?: string } | null }>(['vendor-profile'], '/api/vendor/profile');
  const [err, setErr] = useState<string | null>(null);
  useFocusEffect(useCallback(() => void q.refetch(), [])); // eslint-disable-line react-hooks/exhaustive-deps
  const main = profile.data?.vendor;

  const remove = (b: Branch) =>
    confirmAsk(`Remove the “${b.name}” branch?`, 'Past orders keep their pickup address.', 'Remove', async () => {
      try {
        await api(`/api/vendor/branches/${b.id}`, { method: 'DELETE' });
        q.refetch();
      } catch (e: any) {
        setErr(e.message);
      }
    });

  return (
    <Screen side="shop" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Branches' }} />
      <Button side="shop" title="Add a branch" icon={<Plus color={palettes.shop.onPrimary} size={18} />} onPress={() => router.push('/vendor/branch/new')} />
      <Txt side="shop" muted size={13} style={{ marginVertical: 12 }}>
        Your products are shared by every branch. Customers see all your branches on your store page and choose where to collect from at checkout.
      </Txt>
      <Card side="shop">
        <Txt side="shop" weight="800">Main shop{main?.businessName ? ` · ${main.businessName}` : ''}</Txt>
        <Txt side="shop" muted size={13}>{[main?.streetAddress, main?.city].filter(Boolean).join(', ') || 'Set your main address in Store details.'}</Txt>
      </Card>
      <ErrorNote error={err ? new Error(err) : q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading side="shop" /> : null}
      {q.data && !q.data.branches.length ? <Empty title="No other branches yet" body="Add one for each extra location you sell from." /> : null}
      <View style={{ gap: 10, marginTop: 10 }}>
        {q.data?.branches.map((b) => (
          <Card side="shop" key={b.id}>
            <Row gap={12} style={{ alignItems: 'flex-start' }}>
              {b.imageUrl ? <Img uri={b.imageUrl} style={{ width: 64, height: 56 }} /> : null}
              <View style={{ flex: 1 }}>
                <Row style={{ flexWrap: 'wrap' }}>
                  <Txt side="shop" weight="800">{b.name}</Txt>
                  {b.status ? <Pill label={b.status} tone={b.status === 'Open' ? 'good' : 'neutral'} /> : null}
                </Row>
                <Txt side="shop" muted size={13}>{b.streetAddress}, {b.city}</Txt>
                <Row gap={12} style={{ flexWrap: 'wrap', marginTop: 4 }}>
                  {b.phone ? <Row gap={4}><Phone color={c.muted} size={12} /><Txt side="shop" muted size={12}>{b.phone}</Txt></Row> : null}
                  {b.operatingHours ? <Row gap={4}><Clock color={c.muted} size={12} /><Txt side="shop" muted size={12}>{b.operatingHours}</Txt></Row> : null}
                  {b.latitude == null ? <Row gap={4}><MapPin color={c.danger} size={12} /><Txt side="shop" size={12} color={c.danger}>No pin yet</Txt></Row> : null}
                </Row>
              </View>
            </Row>
            <BranchLogin branch={b} onChanged={q.refetch} />
            <Row gap={8} style={{ marginTop: 10 }}>
              <Button side="shop" small kind="secondary" title="Edit" icon={<Pencil color={c.text} size={14} />} onPress={() => router.push(`/vendor/branch/${b.id}`)} style={{ flex: 1 }} />
              <Button side="shop" small kind="secondary" title="Remove" icon={<Trash2 color={c.danger} size={14} />} onPress={() => remove(b)} style={{ flex: 1 }} />
            </Row>
          </Card>
        ))}
      </View>
      <View style={{ height: 16 }} />
    </Screen>
  );
}

/** The branch's own login (its orders, products and sales), or resetting / removing it. */
function BranchLogin({ branch, onChanged }: { branch: BranchWithLogin; onChanged: () => void }) {
  const c = useColors('shop');
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const url = `/api/vendor/branches/${branch.id}/account`;

  const submit = async () => {
    const problem = (!branch.accountEmail && rules.email(email)) || rules.newPassword(password);
    if (problem) return setErr(problem);
    setErr(null);
    setBusy(true);
    try {
      const d = await api<{ reset?: boolean }>(url, { body: { email: email.trim(), password } });
      tell(d.reset ? 'Password changed' : 'Branch login created', d.reset ? undefined : 'Share the email and password with the branch manager. They sign in to the Closebuy app or website with them.');
      setOpen(false);
      setEmail('');
      setPassword('');
      onChanged();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const removeAccess = () =>
    confirmAsk(`Remove ${branch.name}’s login?`, 'They will no longer see the branch’s orders.', 'Remove', async () => {
      try {
        await api(url, { method: 'DELETE' });
        onChanged();
      } catch (e: any) {
        setErr(e.message);
      }
    });

  return (
    <View style={{ marginTop: 10 }}>
      {branch.accountEmail ? (
        <>
          <Row gap={6}><KeyRound color={c.muted} size={13} /><Txt side="shop" muted size={13} style={{ flex: 1 }} numberOfLines={1}>Login: {branch.accountEmail}</Txt></Row>
          <Row gap={8} style={{ marginTop: 8 }}>
            <Button side="shop" small kind="ghost" title="Reset password" onPress={() => setOpen((o) => !o)} style={{ flex: 1 }} />
            <Button side="shop" small kind="ghost" title="Remove login" onPress={removeAccess} style={{ flex: 1 }} />
          </Row>
        </>
      ) : (
        <Button side="shop" small kind="ghost" title="Create branch login" icon={<UserPlus color={c.text} size={14} />} onPress={() => setOpen((o) => !o)} />
      )}
      {open ? (
        <View style={{ marginTop: 10 }}>
          {!branch.accountEmail ? <Field side="shop" label="Branch email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" /> : null}
          <Field side="shop" label={branch.accountEmail ? 'New password' : 'Temporary password'} value={password} onChangeText={setPassword} autoCapitalize="none" hint="8 or more characters" />
          {err ? <Txt side="shop" size={12} color={c.danger} style={{ marginBottom: 8 }}>{err}</Txt> : null}
          <Button side="shop" small title="Save login" loading={busy} disabled={!password || (!branch.accountEmail && !email)} onPress={submit} />
        </View>
      ) : err ? (
        <Txt side="shop" size={12} color={c.danger} style={{ marginTop: 6 }}>{err}</Txt>
      ) : null}
    </View>
  );
}
