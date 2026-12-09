import { router, Stack } from 'expo-router';
import { Headset } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Empty, ErrorNote, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { ago } from '@/lib/format';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';

type Case = { id: string; number: string; status: 'open' | 'closed'; customer: string; lastAt: string; last: { sender: string; body: string } | null; unread: boolean };

/** Admins: customers who asked for a person in Help & support. */
export default function SupportInbox() {
  const c = useColors('shop');
  const q = useGet<{ tickets: Case[] }>(['admin-support'], '/api/admin/support', { refetchInterval: 15000 });
  return (
    <Screen side="shop" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Support inbox' }} />
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading /> : null}
      {q.data && !q.data.tickets.length ? <Empty icon={<Headset color={c.muted} size={28} />} title="No support cases" body="When a customer taps Talk to a person, their case shows here." /> : null}
      {q.data?.tickets.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push(`/admin/support/${t.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border })}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt side="shop" weight={t.unread ? '800' : '600'} numberOfLines={1} style={{ flex: 1 }}>{t.customer}</Txt>
            <Txt side="shop" size={12} muted>{ago(t.lastAt)}</Txt>
          </Row>
          <Row gap={8} style={{ marginTop: 3 }}>
            <Txt side="shop" size={12} muted>{t.number}</Txt>
            {t.status === 'closed' ? <Pill label="Closed" /> : t.unread ? <Pill label="New" tone="warn" /> : null}
          </Row>
          {t.last ? <Txt side="shop" size={14} muted numberOfLines={1} style={{ marginTop: 3 }}>{t.last.sender === 'admin' ? 'You: ' : ''}{t.last.body}</Txt> : null}
          <View />
        </Pressable>
      ))}
    </Screen>
  );
}
