import { router, Stack } from 'expo-router';
import { ChevronRight, Headset, MessageSquare } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Button, Empty, ErrorNote, Loading, Row, Screen, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { radius } from '@/lib/theme';
import { Avatar, shortTime, type Summary } from '../messages/index';

/** Everything you can chat in: Help & support at the top, then your conversations with businesses and customers. */
export default function ChatHub() {
  const { c } = useSide();
  const { user } = useSession();
  const q = useGet<{ conversations: Summary[] }>(['messages'], user ? '/api/messages' : null, { refetchInterval: 15000 });
  const support = useGet<{ ticket: { number: string; status: string } | null; unread: number }>(['support-unread'], user ? '/api/support/ticket' : null, { refetchInterval: 15000 });
  const open = support.data?.ticket?.status === 'open' ? support.data.ticket : null;
  return (
    <Screen edges={[]} refreshing={q.isRefetching} onRefresh={user ? q.refetch : undefined}>
      <Stack.Screen options={{ title: 'Chat' }} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/chat/help')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Headset color={c.onPrimary} size={22} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="800">Help & support</Txt>
          <Txt size={13} muted>{open ? `Case ${open.number} with our team${support.data?.unread ? ' · new reply' : ''}` : 'Questions about orders, payments, delivery or your account'}</Txt>
        </View>
        {support.data?.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger }} /> : null}
        <ChevronRight color={c.text} size={18} />
      </Pressable>

      <Txt weight="700" muted size={13} style={{ marginTop: 24, marginBottom: 4, letterSpacing: 0.4 }}>MESSAGES</Txt>
      {!user ? (
        <Empty title="Sign in to message" body="Talk to professionals before you book, and to your customers." action={<Button title="Sign in" onPress={() => router.push('/sign-in')} />} />
      ) : (
        <>
          <ErrorNote error={q.error} onRetry={q.refetch} />
          {q.isLoading ? <Loading /> : null}
          {q.data && !q.data.conversations.length ? <Empty icon={<MessageSquare color={c.muted} size={28} />} title="No messages yet" body="Ask a professional a question from their page, or message them about a booking." /> : null}
          {q.data?.conversations.map((m) => (
            <Pressable key={m.id} accessibilityRole="button" onPress={() => router.push(`/messages/${m.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border })}>
              <Row gap={12} style={{ alignItems: 'flex-start' }}>
                <Avatar name={m.withName} image={m.withImage} />
                <View style={{ flex: 1 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt weight={m.unread ? '800' : '600'} numberOfLines={1} style={{ flex: 1 }}>{m.withName}</Txt>
                    {m.last ? <Txt muted size={12}>{shortTime(m.last.at)}</Txt> : null}
                  </Row>
                  <Txt size={14} muted={!m.unread} numberOfLines={1}>{m.last ? `${m.last.mine ? 'You: ' : ''}${m.last.body}` : 'No messages yet'}</Txt>
                  {m.as === 'provider' ? <Txt muted size={11}>CUSTOMER</Txt> : null}
                </View>
                {m.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary, marginTop: 8 }} /> : null}
              </Row>
            </Pressable>
          ))}
        </>
      )}
    </Screen>
  );
}
