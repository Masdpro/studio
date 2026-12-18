import { router, Stack, useFocusEffect } from 'expo-router';
import { ListChecks, Plus } from 'lucide-react-native';
import { useCallback } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, ErrorNote, Img, Loading, Pill, Row, Screen, Txt } from '@/components/ui';
import { duration } from '@/lib/format';
import { useGet } from '@/lib/query';
import { useRoleApproval } from '@/lib/business';
import { useColors } from '@/lib/side';
import { naira } from '@/lib/theme';
import type { ProService } from '@/lib/types';

export default function ProServices() {
  const c = useColors('book');
  const q = useGet<{ services: ProService[] }>(['pro-services'], '/api/provider/services');
  useFocusEffect(useCallback(() => void q.refetch(), [])); // eslint-disable-line react-hooks/exhaustive-deps
  // Until the business is approved, services are saved hidden and can't be shown.
  const approval = useRoleApproval('provider');
  const hidden = !!approval && !approval.mayTrade;
  return (
    <Screen side="book" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Services' }} />
      <Row gap={8}>
        <Button side="book" title="Quick add" icon={<ListChecks color={c.onPrimary} size={18} />} onPress={() => router.push('/pro/quick-add')} style={{ flex: 1 }} />
        <Button side="book" kind="secondary" title="Add one" icon={<Plus color={c.text} size={18} />} onPress={() => router.push('/pro/service/new')} style={{ flex: 1 }} />
      </Row>
      {hidden ? (
        <Card side="book" style={{ marginTop: 12 }}>
          <Txt side="book" weight="700">Hidden until you’re approved</Txt>
          <Txt side="book" size={13} muted style={{ marginTop: 4 }}>Add your services now. Customers can’t see or book them yet; once Closebuy approves your business, you can show them.</Txt>
        </Card>
      ) : null}
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading side="book" /> : null}
      {q.data && !q.data.services.length ? <Empty title="No services yet" body="Use Quick add to pick from common services with typical prices, or add one of your own." /> : null}
      <View style={{ gap: 10, marginTop: 14 }}>
        {q.data?.services.map((s) => (
          <Card side="book" key={s.id} onPress={() => router.push(`/pro/service/${s.id}`)}>
            <Row gap={12}>
              <Img uri={s.portfolio[0]?.imageUrl} style={{ width: 60, height: 60, opacity: s.paused ? 0.5 : 1 }} />
              <View style={{ flex: 1 }}>
                <Txt side="book" weight="700">{s.name}</Txt>
                <Txt side="book" size={13} muted>{s.priceFrom ? 'from ' : ''}{naira(s.price)} · {duration(s.durationMin)} · {s.portfolio.length} photos</Txt>
                {s.paused ? <Pill label={hidden ? 'Hidden until approved' : 'Paused'} /> : null}
              </View>
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
