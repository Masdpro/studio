import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorNote, Loading, Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { font, radius } from '@/lib/theme';
import { Avatar, shortTime, type Summary } from './index';

type Msg = { id: string; mine: boolean; body: string; bookingId: string | null; createdAt: string };
const SAFETY = 'Keep payments in Closebuy: your money is protected until the job is done.';

/**
 * One conversation. `/messages/new?provider=<id>` or `?booking=<id>` starts one (or opens the
 * existing thread with that business or about that booking).
 */
export default function Thread() {
  const { id, provider, booking } = useLocalSearchParams<{ id: string; provider?: string; booking?: string }>();
  const isNew = id === 'new';
  const c = useColors('book');
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const lookup = useGet<{ conversationId: string | null; withName: string }>(['message-lookup', provider, booking], isNew ? `/api/messages?${booking ? `booking=${booking}` : `provider=${provider}`}` : null);
  const thread = useGet<{ conversation: Summary; messages: Msg[] }>(['message-thread', id], isNew ? null : `/api/messages/${id}`, { refetchInterval: 5000 });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = useRef<FlatList<Msg>>(null);

  // A thread already exists for this business or booking: open it instead.
  useEffect(() => {
    if (isNew && lookup.data?.conversationId) router.replace(`/messages/${lookup.data.conversationId}`);
  }, [isNew, lookup.data]);
  // Opening a thread marks it read: refresh the list's unread dots.
  const count = thread.data?.messages.length;
  useEffect(() => {
    if (count != null) qc.invalidateQueries({ queryKey: ['messages'] });
  }, [count, qc]);

  const withName = thread.data?.conversation.withName ?? lookup.data?.withName ?? '';
  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setErr(null);
    setBusy(true);
    try {
      if (isNew) {
        const r = await api<{ conversationId: string }>('/api/messages', { body: { body, providerId: booking ? undefined : provider, bookingId: booking } });
        setText('');
        qc.invalidateQueries({ queryKey: ['messages'] });
        router.replace(`/messages/${r.conversationId}`);
        return;
      }
      await api(`/api/messages/${id}`, { body: { body } });
      setText('');
      await thread.refetch();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const msgs = [...(thread.data?.messages ?? [])].reverse(); // newest at the bottom of an inverted list
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Row gap={10}>
              {withName ? <Avatar name={withName} image={thread.data?.conversation.withImage ?? null} size={32} /> : null}
              <Txt side="book" weight="800" size={17} numberOfLines={1}>{withName}</Txt>
            </Row>
          ),
        }}
      />
      {(isNew ? lookup.isLoading : thread.isLoading) ? <Loading side="book" /> : null}
      <ErrorNote error={thread.error ?? lookup.error} />
      <FlatList
        ref={list}
        inverted
        data={msgs}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 14, gap: 8 }}
        ListFooterComponent={
          <Txt side="book" muted size={12} center style={{ marginBottom: 10, paddingHorizontal: 20 }}>
            {isNew ? (booking ? 'Send a message about this booking. ' : `Ask ${withName || 'them'} anything before you book. `) : ''}{SAFETY}
          </Txt>
        }
        renderItem={({ item: m }) => (
          <View style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: m.mine ? c.primary : c.card, borderRadius: 18, borderBottomRightRadius: m.mine ? 4 : 18, borderBottomLeftRadius: m.mine ? 18 : 4, paddingHorizontal: 12, paddingVertical: 8, borderWidth: m.mine ? 0 : 1, borderColor: c.border }}>
            {m.bookingId ? <Txt side="book" size={11} color={m.mine ? c.onPrimary : c.muted}>About a booking</Txt> : null}
            <Txt side="book" size={15} color={m.mine ? c.onPrimary : c.text} selectable>{m.body}</Txt>
            <Txt side="book" size={10} color={m.mine ? c.onPrimary : c.muted} style={{ alignSelf: 'flex-end', marginTop: 2, opacity: 0.8 }}>{shortTime(m.createdAt)}</Txt>
          </View>
        )}
      />
      {err ? <Txt side="book" size={13} color={c.danger} style={{ paddingHorizontal: 16 }}>{err}</Txt> : null}
      <Row gap={8} style={{ alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={withName ? `Message ${withName}` : 'Message'}
          placeholderTextColor={c.muted}
          multiline
          maxLength={1000}
          accessibilityLabel="Message"
          style={{ flex: 1, maxHeight: 120, minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, color: c.text, paddingHorizontal: 12, paddingVertical: 10, ...font('500'), fontSize: 15 }}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={busy || !text.trim()} onPress={send} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={c.onPrimary} /> : <Send color={text.trim() ? c.onPrimary : c.muted} size={18} />}
        </Pressable>
      </Row>
    </KeyboardAvoidingView>
  );
}
