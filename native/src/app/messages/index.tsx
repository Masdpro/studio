import { router, Stack } from 'expo-router';
import { MessageSquare } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Empty, ErrorNote, Img, Loading, Row, Screen, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';

export type Summary = { id: string; as: 'customer' | 'provider'; withName: string; withImage: string | null; providerSlug: string | null; last: { body: string; mine: boolean; at: string } | null; unread: boolean };

export const shortTime = (iso: string) => {
  const d = new Date(iso);
  return new Date().toDateString() === d.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

export function Avatar({ name, image, size = 44 }: { name: string; image: string | null; size?: number }) {
  const c = useColors('book');
  if (image) return <Img uri={image} style={{ width: size, height: size }} radius={size / 2} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Txt side="book" weight="800" color={c.primary}>{name.slice(0, 1).toUpperCase()}</Txt>
    </View>
  );
}

/** Everyone you're talking to: professionals (as a customer) and customers (as a business). */
export default function Messages() {
  const { user } = useSession();
  const c = useColors('book');
  const q = useGet<{ conversations: Summary[] }>(['messages'], user ? '/api/messages' : null, { refetchInterval: 15000 });
  if (!user) return <SignInPrompt title="Messages" body="Sign in to talk to professionals and your customers." />;
  return (
    <Screen side="book" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Messages' }} />
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading side="book" /> : null}
      {q.data && !q.data.conversations.length ? <Empty icon={<MessageSquare color={c.muted} size={28} />} title="No messages yet" body="Ask a professional a question from their page, or message them about a booking." /> : null}
      {q.data?.conversations.map((m) => (
        <Pressable key={m.id} accessibilityRole="button" onPress={() => router.push(`/messages/${m.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border })}>
          <Row gap={12} style={{ alignItems: 'flex-start' }}>
            <Avatar name={m.withName} image={m.withImage} />
            <View style={{ flex: 1 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt side="book" weight={m.unread ? '800' : '600'} numberOfLines={1} style={{ flex: 1 }}>{m.withName}</Txt>
                {m.last ? <Txt side="book" muted size={12}>{shortTime(m.last.at)}</Txt> : null}
              </Row>
              <Txt side="book" size={14} muted={!m.unread} numberOfLines={1}>{m.last ? `${m.last.mine ? 'You: ' : ''}${m.last.body}` : 'No messages yet'}</Txt>
              {m.as === 'provider' ? <Txt side="book" muted size={11}>CUSTOMER</Txt> : null}
            </View>
            {m.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary, marginTop: 8 }} /> : null}
          </Row>
        </Pressable>
      ))}
    </Screen>
  );
}
