import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorNote, Loading, Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { font, radius } from '@/lib/theme';

type Line = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string };
type Detail = { ticket: { id: string; number: string; status: 'open' | 'closed'; customer: { name: string; email: string; phone: string } }; messages: Line[] };

const time = (d: string) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** One support case: the customer's messages (and what they asked the assistant first), and your replies. */
export default function SupportCase() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors('shop');
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const q = useGet<Detail>(['admin-support', id], `/api/admin/support/${id}`, { refetchInterval: 8000 });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = q.data;

  const act = async (body: Record<string, unknown>, method: 'POST' | 'PATCH') => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<Detail>(`/api/admin/support/${id}`, { method, body });
      qc.setQueryData(['admin-support', id], r);
      qc.invalidateQueries({ queryKey: ['admin-support'] });
      if (method === 'POST') setText('');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const msgs = [...(d?.messages ?? [])].reverse();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{ title: d ? `${d.ticket.customer.name || d.ticket.customer.email} ${d.ticket.number}` : 'Support case' }} />
      {q.isLoading ? <Loading /> : null}
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {d ? (
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.border }}>
          <Txt side="shop" size={12} muted numberOfLines={1} style={{ flex: 1 }}>{d.ticket.customer.email}{d.ticket.customer.phone ? ` · ${d.ticket.customer.phone}` : ''}</Txt>
          <Button side="shop" small kind="secondary" title={d.ticket.status === 'open' ? 'Close case' : 'Reopen'} onPress={() => act({ status: d.ticket.status === 'open' ? 'closed' : 'open' }, 'PATCH')} />
        </Row>
      ) : null}
      <FlatList
        inverted
        data={msgs}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 14, gap: 8 }}
        renderItem={({ item: m }) => {
          const mine = m.sender === 'admin';
          return (
            <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '84%', backgroundColor: mine ? c.primary : c.card, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, borderWidth: mine ? 0 : 1, borderStyle: m.sender === 'ai' ? 'dashed' : 'solid', borderColor: c.border }}>
              <Txt side="shop" size={11} color={mine ? c.onPrimary : c.muted}>{m.sender === 'ai' ? 'Automatic reply' : m.sender === 'user' ? 'Customer' : 'You'} · {time(m.createdAt)}</Txt>
              <Txt side="shop" size={15} color={mine ? c.onPrimary : c.text} selectable>{m.body}</Txt>
            </View>
          );
        }}
      />
      {err ? <Txt side="shop" size={13} color={c.danger} style={{ paddingHorizontal: 16 }}>{err}</Txt> : null}
      <Row gap={8} style={{ alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
        <TextInput value={text} onChangeText={setText} placeholder="Write a reply" placeholderTextColor={c.muted} multiline maxLength={1500} accessibilityLabel="Reply"
          style={{ flex: 1, maxHeight: 120, minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, color: c.text, paddingHorizontal: 12, paddingVertical: 10, ...font('500'), fontSize: 15 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={busy || !text.trim()} onPress={() => act({ body: text }, 'POST')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Send color={text.trim() ? c.onPrimary : c.muted} size={18} />}
        </Pressable>
      </Row>
    </KeyboardAvoidingView>
  );
}
