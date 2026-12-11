import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Headset, Send } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Empty, Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { font, radius } from '@/lib/theme';

type Line = { id: string; role: 'user' | 'admin' | 'ai'; text: string; at: number };
type TicketData = { ticket: { id: string; number: string; status: 'open' | 'closed' } | null; messages?: { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string }[]; unread?: number };

const SUGGESTIONS = ['Where is my order?', 'I need a refund', 'A problem with my delivery', 'Help with my account'];

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * One chat with Closebuy support (the admin Support inbox). `?t=<id>` shows that chat and its history;
 * without it, the open chat, or a new one whose first message opens it. A closed chat is read-only, with a
 * button to start a new one.
 */
export default function HelpChat() {
  const { c } = useSide();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { user } = useSession();
  const qc = useQueryClient();
  const { t: tParam } = useLocalSearchParams<{ t?: string }>();
  const key = ['support-ticket', tParam ?? 'current'];
  const t = useGet<TicketData>(key, user ? `/api/support/ticket${tParam ? `?t=${encodeURIComponent(tParam)}` : ''}` : null, { refetchInterval: 8000 });
  const ticket = t.data?.ticket ?? null;
  const open = ticket?.status === 'open';
  useEffect(() => {
    qc.invalidateQueries({ queryKey: ['support-unread'] });
  }, [t.data?.messages?.length, t.data?.ticket?.status, qc]);

  // 'ai' lines are the automatic reply sent when a case opens.
  const lines: Line[] = (t.data?.messages ?? []).map((m) => ({ id: m.id, role: m.sender, text: m.body, at: +new Date(m.createdAt) }));

  const send = async (raw?: string) => {
    const body = (raw ?? text).trim();
    if (!body || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const d = await api<TicketData>('/api/support/ticket', { body: { body, ticketId: ticket?.id } });
      setText('');
      if (d.ticket && d.ticket.id !== tParam) {
        // A new chat was opened: show it by its own id from now on.
        qc.setQueryData(['support-ticket', d.ticket.id], d);
        router.setParams({ t: d.ticket.id });
      } else {
        qc.setQueryData(key, d);
      }
      qc.invalidateQueries({ queryKey: ['support-unread'] });
    } catch (e: any) {
      setErr(e?.message || 'Not sent. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <Stack.Screen
      options={{
        headerTitle: () => (
          <Row gap={10}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Headset color={c.onPrimary} size={17} />
            </View>
            <View>
              <Txt weight="800" size={16}>Help & support</Txt>
              <Txt size={11} muted>{ticket ? `Case ${ticket.number}${open ? '' : ' · closed'}` : 'New chat · Closebuy team'}</Txt>
            </View>
          </Row>
        ),
      }}
    />
  );

  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 20, justifyContent: 'center' }}>
        {header}
        <Empty icon={<Headset color={c.muted} size={28} />} title="Talk to our team" body="Sign in so we can look at your orders and reply to you." action={<Button title="Sign in" onPress={() => router.push('/sign-in')} />} />
      </View>
    );
  }

  const data = [...lines].reverse(); // newest at the bottom of an inverted list
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      {header}
      <FlatList
        inverted
        data={data}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 14, gap: 8, flexGrow: 1 }}
        ListFooterComponent={
          <View style={{ alignSelf: 'flex-start', maxWidth: '84%', backgroundColor: c.card, borderRadius: 18, borderBottomLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: c.border, marginBottom: 8 }}>
            <Txt size={11} weight="700" color={c.primary} style={{ marginBottom: 2 }}>Closebuy support</Txt>
            <Txt size={15} style={{ lineHeight: 21 }}>Hi{user.name ? ` ${user.name.split(' ')[0]}` : ''}! Tell us what you need help with: an order, a payment, a delivery, a booking or your account. A member of our team will reply here.</Txt>
          </View>
        }
        renderItem={({ item: m }) => {
          const mine = m.role === 'user';
          return (
            <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '84%', backgroundColor: mine ? c.primary : c.card, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4, paddingHorizontal: 12, paddingVertical: 8, borderWidth: mine ? 0 : 1, borderColor: c.border }}>
              {!mine ? <Txt size={11} weight="700" color={c.primary} style={{ marginBottom: 2 }}>{m.role === 'ai' ? 'Closebuy support · automatic reply' : 'Closebuy support'}</Txt> : null}
              <Txt size={15} color={mine ? c.onPrimary : c.text} selectable style={{ lineHeight: 21 }}>{m.text}</Txt>
              <Txt size={10} color={mine ? c.onPrimary : c.muted} style={{ alignSelf: 'flex-end', marginTop: 2, opacity: 0.8 }}>{time(m.at)}</Txt>
            </View>
          );
        }}
      />
      {ticket && !open ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card, gap: 10 }}>
          <Txt size={13} muted style={{ textAlign: 'center' }}>This chat is closed.</Txt>
          <Button title="Start a new chat" onPress={() => router.replace('/chat/help')} />
        </View>
      ) : null}
      {!ticket && !lines.length && !busy ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 10 }}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} accessibilityRole="button" onPress={() => setText(s + ': ')} style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 })}>
              <Txt size={13} weight="600">{s}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {err ? <Txt size={13} color={c.danger} style={{ paddingHorizontal: 14, paddingBottom: 6 }}>{err}</Txt> : null}
      {ticket && !open ? null : <Row gap={8} style={{ alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Write to our team"
          placeholderTextColor={c.muted}
          multiline
          maxLength={1500}
          accessibilityLabel="Message"
          style={{ flex: 1, maxHeight: 120, minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, color: c.text, paddingHorizontal: 12, paddingVertical: 10, ...font('500'), fontSize: 15 }}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={busy || !text.trim()} onPress={() => send()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Send color={text.trim() ? c.onPrimary : c.muted} size={18} />}
        </Pressable>
      </Row>}
    </KeyboardAvoidingView>
  );
}
