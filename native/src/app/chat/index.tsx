import { router, Stack } from 'expo-router';
import { Headset, MessageSquare, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Button, Empty, ErrorNote, Loading, Row, Screen, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { radius } from '@/lib/theme';
import { Avatar, shortTime, type Summary } from '../messages/index';

export type SupportCase = { id: string; number: string; status: 'open' | 'closed'; lastAt: string; last: { body: string; mine: boolean } | null; unread: number };

type Item =
  | { kind: 'support'; at: string; c: SupportCase }
  | { kind: 'message'; at: string; m: Summary };

/**
 * All your chats in one list, newest first: chats with Closebuy support (each its own conversation, open or
 * closed) and with businesses and customers. "Chat with support" at the top continues the open support
 * chat or starts a new one.
 */
export default function ChatHub() {
  const { c } = useSide();
  const { user } = useSession();
  const q = useGet<{ conversations: Summary[] }>(['messages'], user ? '/api/messages' : null, { refetchInterval: 15000 });
  const s = useGet<{ cases: SupportCase[]; unread: number }>(['support-unread'], user ? '/api/support/ticket?list=1' : null, { refetchInterval: 15000 });
  const open = s.data?.cases.find((x) => x.status === 'open');

  const items: Item[] = [
    ...(s.data?.cases ?? []).map((x): Item => ({ kind: 'support', at: x.lastAt, c: x })),
    ...(q.data?.conversations ?? []).map((m): Item => ({ kind: 'message', at: m.last?.at ?? '1970-01-01', m })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const refresh = () => {
    q.refetch();
    s.refetch();
  };

  return (
    <Screen edges={[]} refreshing={q.isRefetching || s.isRefetching} onRefresh={user ? refresh : undefined}>
      <Stack.Screen options={{ title: 'Chat' }} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(open ? `/chat/help?t=${open.id}` : '/chat/help')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          {open ? <Headset color={c.onPrimary} size={22} /> : <Plus color={c.onPrimary} size={22} />}
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="800">{open ? 'Continue your support chat' : 'Chat with Closebuy support'}</Txt>
          <Txt size={13} muted>{open ? `Case ${open.number} is open` : 'Questions about orders, payments, delivery or your account'}</Txt>
        </View>
      </Pressable>

      <Txt weight="700" muted size={13} style={{ marginTop: 24, marginBottom: 4, letterSpacing: 0.4 }}>CHATS</Txt>
      {!user ? (
        <Empty title="Sign in to chat" body="Talk to our team, ask professionals questions before you book, and chat with your customers." action={<Button title="Sign in" onPress={() => router.push('/sign-in')} />} />
      ) : (
        <>
          <ErrorNote error={q.error ?? s.error} onRetry={refresh} />
          {q.isLoading || s.isLoading ? <Loading /> : null}
          {q.data && s.data && !items.length ? <Empty icon={<MessageSquare color={c.muted} size={28} />} title="No chats yet" body="Chat with our team above, ask a professional a question from their page, or message them about a booking." /> : null}
          {items.map((it) =>
            it.kind === 'support' ? (
              <Pressable key={`s${it.c.id}`} accessibilityRole="button" onPress={() => router.push(`/chat/help?t=${it.c.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border })}>
                <Row gap={12} style={{ alignItems: 'flex-start' }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: it.c.status === 'open' ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center' }}>
                    <Headset color={it.c.status === 'open' ? c.onPrimary : c.muted} size={20} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Row gap={6} style={{ flex: 1 }}>
                        <Txt weight={it.c.unread ? '800' : '600'} numberOfLines={1}>Closebuy support</Txt>
                        <Txt muted size={12}>{it.c.number}</Txt>
                      </Row>
                      <Txt muted size={12}>{shortTime(it.c.lastAt)}</Txt>
                    </Row>
                    <Txt size={14} muted={!it.c.unread} numberOfLines={1}>{it.c.last ? `${it.c.last.mine ? 'You: ' : ''}${it.c.last.body}` : 'No messages yet'}</Txt>
                    <Txt muted size={11} weight="700" color={it.c.status === 'open' ? c.primary : c.muted}>{it.c.status === 'open' ? 'OPEN' : 'CLOSED'}</Txt>
                  </View>
                  {it.c.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary, marginTop: 8 }} /> : null}
                </Row>
              </Pressable>
            ) : (
              <Pressable key={`m${it.m.id}`} accessibilityRole="button" onPress={() => router.push(`/messages/${it.m.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border })}>
                <Row gap={12} style={{ alignItems: 'flex-start' }}>
                  <Avatar name={it.m.withName} image={it.m.withImage} />
                  <View style={{ flex: 1 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Txt weight={it.m.unread ? '800' : '600'} numberOfLines={1} style={{ flex: 1 }}>{it.m.withName}</Txt>
                      {it.m.last ? <Txt muted size={12}>{shortTime(it.m.last.at)}</Txt> : null}
                    </Row>
                    <Txt size={14} muted={!it.m.unread} numberOfLines={1}>{it.m.last ? `${it.m.last.mine ? 'You: ' : ''}${it.m.last.body}` : 'No messages yet'}</Txt>
                    {it.m.as === 'provider' ? <Txt muted size={11}>CUSTOMER</Txt> : null}
                  </View>
                  {it.m.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary, marginTop: 8 }} /> : null}
                </Row>
              </Pressable>
            ),
          )}
        </>
      )}
    </Screen>
  );
}
