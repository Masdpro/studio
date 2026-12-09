import { useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Headset, Send, UserRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { font, radius } from '@/lib/theme';

type Line = { id: string; role: 'user' | 'ai' | 'admin'; text: string; at: number };
type TicketData = { ticket: { id: string; number: string; status: 'open' | 'closed' } | null; messages?: { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string }[]; unread?: number };

const GREETING = 'Hello! I’m Closebuy’s help assistant. Ask me about orders, payments, deliveries, bookings or your account, and I’ll help you sort it out.';
const SUGGESTIONS = ['Where is my order?', 'How do refunds work?', 'How much is delivery?', 'How do I sell on Closebuy?'];

// Kept while the app is open, so leaving and coming back keeps the conversation.
let saved: Line[] = [{ id: 'hello', role: 'ai', text: GREETING, at: Date.now() }];

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * Help & support: the same assistant as the website's chat bubble, as a chat. "Talk to a person" hands the
 * chat to Closebuy's team (the admin support inbox); from then on messages go to them and their replies show here.
 */
export default function HelpChat() {
  const { c } = useSide();
  const insets = useSafeAreaInsets();
  const [lines, setLines] = useState<Line[]>(saved);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Line>>(null);
  const { user } = useSession();
  const qc = useQueryClient();
  // A case with the team that is still open: this chat talks to them instead of the assistant.
  const t = useGet<TicketData>(['support-ticket'], user ? '/api/support/ticket' : null, { refetchInterval: 8000 });
  const ticket = t.data?.ticket?.status === 'open' ? t.data.ticket : null;
  useEffect(() => {
    if (ticket) qc.invalidateQueries({ queryKey: ['support-unread'] });
  }, [ticket, t.data?.messages?.length, qc]);
  const personLines: Line[] = ticket
    ? [
        ...(t.data?.messages ?? []).filter((m) => m.sender !== 'ai').map((m) => ({ id: m.id, role: m.sender, text: m.body, at: +new Date(m.createdAt) })),
      ]
    : [];

  const toPerson = async (body: string) => {
    if (!user) return router.push('/sign-in');
    setBusy(true);
    try {
      const transcript = ticket ? undefined : lines.filter((l) => l.id !== 'hello' && l.role !== 'admin').map((l) => ({ role: l.role, text: l.text }));
      const d = await api<TicketData>('/api/support/ticket', { body: { body, transcript } });
      qc.setQueryData(['support-ticket'], d);
      setText('');
    } catch (e: any) {
      update([...lines, { id: `e${Date.now()}`, role: 'ai', text: e?.message || 'Could not reach our team. Please try again.', at: Date.now() }]);
    } finally {
      setBusy(false);
    }
  };

  const update = (next: Line[]) => {
    saved = next;
    setLines(next);
  };

  const send = async (raw?: string) => {
    const body = (raw ?? text).trim();
    if (!body || busy) return;
    if (ticket) return toPerson(body);
    const mine: Line = { id: `u${Date.now()}`, role: 'user', text: body, at: Date.now() };
    const next = [...lines, mine];
    update(next);
    setText('');
    setBusy(true);
    try {
      const r = await api<{ reply: string }>('/api/support/chat', { body: { messages: next.filter((l) => l.id !== 'hello').map((l) => ({ role: l.role, text: l.text })) } });
      update([...next, { id: `a${Date.now()}`, role: 'ai', text: r.reply, at: Date.now() }]);
    } catch (e: any) {
      update([...next, { id: `e${Date.now()}`, role: 'ai', text: e?.message || 'Sorry, I’m having trouble connecting right now. Please try again in a moment.', at: Date.now() }]);
    } finally {
      setBusy(false);
    }
  };

  const shown = ticket ? personLines : lines;
  const data = [...shown].reverse(); // newest at the bottom of an inverted list
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Row gap={10}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Headset color={c.onPrimary} size={17} />
              </View>
              <View>
                <Txt weight="800" size={16}>Help & support</Txt>
                <Txt size={11} muted>{ticket ? `Closebuy team · case ${ticket.number}` : busy ? 'Typing…' : 'Assistant · usually replies in seconds'}</Txt>
              </View>
            </Row>
          ),
        }}
      />
      <FlatList
        ref={list}
        inverted
        data={data}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 14, gap: 8 }}
        ListHeaderComponent={busy ? (
          <View style={{ alignSelf: 'flex-start', backgroundColor: c.card, borderRadius: 18, borderBottomLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: c.border }}>
            <ActivityIndicator size="small" color={c.primary} />
          </View>
        ) : undefined}
        renderItem={({ item: m }) => {
          const mine = m.role === 'user';
          return (
            <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '84%', backgroundColor: mine ? c.primary : c.card, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4, paddingHorizontal: 12, paddingVertical: 8, borderWidth: mine ? 0 : 1, borderColor: c.border }}>
              {m.role === 'admin' ? <Txt size={11} weight="700" color={c.primary} style={{ marginBottom: 2 }}>Closebuy support</Txt> : null}
              <Txt size={15} color={mine ? c.onPrimary : c.text} selectable style={{ lineHeight: 21 }}>{m.text}</Txt>
              <Txt size={10} color={mine ? c.onPrimary : c.muted} style={{ alignSelf: 'flex-end', marginTop: 2, opacity: 0.8 }}>{time(m.at)}</Txt>
            </View>
          );
        }}
      />
      {ticket ? (
        <View style={{ marginHorizontal: 14, marginBottom: 8, padding: 10, borderRadius: radius.md, backgroundColor: c.primarySoft }}>
          <Txt size={13}>You’re talking to Closebuy’s team (case {ticket.number}). We’ll send you a notification when we reply.</Txt>
        </View>
      ) : lines.length > 1 && !busy ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => toPerson(text.trim() || 'I’d like to talk to a person, please.')}
          style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.primary, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 })}
        >
          <UserRound color={c.primary} size={16} />
          <Txt size={13} weight="700" color={c.primary}>Talk to a person</Txt>
        </Pressable>
      ) : null}
      {!ticket && lines.length === 1 && !busy ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 10 }}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} accessibilityRole="button" onPress={() => send(s)} style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 })}>
              <Txt size={13} weight="600">{s}</Txt>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => toPerson(text.trim() || 'I’d like to talk to a person, please.')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.primary, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 })}>
            <UserRound color={c.primary} size={14} />
            <Txt size={13} weight="700" color={c.primary}>Talk to a person</Txt>
          </Pressable>
        </View>
      ) : null}
      <Row gap={8} style={{ alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={ticket ? "Write to our team" : "Ask a question"}
          placeholderTextColor={c.muted}
          multiline
          maxLength={1500}
          accessibilityLabel="Message"
          style={{ flex: 1, maxHeight: 120, minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, color: c.text, paddingHorizontal: 12, paddingVertical: 10, ...font('500'), fontSize: 15 }}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={busy || !text.trim()} onPress={() => send()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Send color={text.trim() ? c.onPrimary : c.muted} size={18} />}
        </Pressable>
      </Row>
    </KeyboardAvoidingView>
  );
}
