import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stat } from '@/components/Stat';
import { Card, Chip, Divider, ErrorNote, Loading, Row, Screen, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { naira } from '@/lib/theme';

type Totals = { orders: number; revenue: number; completed: number; cancelled: number };
type Analytics = { rows: (Totals & { id: string; name: string })[]; total: Totals; trend: Record<string, number | string>[]; series: { id: string; name: string }[] };
type Activity = { id: string; name: string; orders: number; spent: number; recent: { id: string; date: number; store: string; items: string; total: number; status: string }[] };

/** Sales for the last 30 days (orders, revenue, by branch), and what branch logins have been buying. Same as the website's Analytics tab. */
export default function Sales() {
  const { as } = useLocalSearchParams<{ as?: string }>();
  const branch = as === 'branch';
  const c = useColors('shop');
  const q = useGet<Analytics>(['vendor-analytics', branch ? 'branch' : 'vendor'], branch ? '/api/branch/analytics' : '/api/vendor/analytics');
  const activity = useGet<{ branches: Activity[] }>(['vendor-branch-activity'], branch ? null : '/api/vendor/branch-activity');
  const [filter, setFilter] = useState('all');

  const data = q.data;
  const shown = !data ? [] : filter === 'all' ? data.rows : data.rows.filter((r) => r.id === filter);
  const total = !data ? null : filter === 'all' ? data.total : shown[0] ?? data.total;
  const keys = !data ? [] : filter === 'all' ? data.series.map((s) => s.id) : [filter];
  const days = (data?.trend ?? []).map((d) => ({ date: String(d.date), value: keys.reduce((n, k) => n + (Number(d[k]) || 0), 0) }));
  const max = Math.max(1, ...days.map((d) => d.value));

  return (
    <Screen side="shop" edges={[]} refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); void activity.refetch(); }}>
      <Stack.Screen options={{ title: 'Sales' }} />
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading side="shop" /> : null}
      {data && total ? (
        <>
          {data.rows.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12, flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
              <Chip side="shop" label="All branches" active={filter === 'all'} onPress={() => setFilter('all')} />
              {data.rows.map((r) => <Chip side="shop" key={r.id} label={r.name} active={filter === r.id} onPress={() => setFilter(r.id)} />)}
            </ScrollView>
          ) : null}
          <Row style={{ flexWrap: 'wrap' }} gap={10}>
            <Stat side="shop" label="Orders" value={total.orders} />
            <Stat side="shop" label="Revenue" value={naira(total.revenue)} />
            <Stat side="shop" label="Completed" value={total.completed} />
            <Stat side="shop" label="Cancelled" value={total.cancelled} />
          </Row>

          <Card side="shop" style={{ marginTop: 16 }}>
            <Txt side="shop" weight="800" style={{ marginBottom: 10 }}>Revenue, last 30 days</Txt>
            <View accessibilityLabel={`Revenue over the last 30 days, ${naira(days.reduce((n, d) => n + d.value, 0))} in total`} style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 2 }}>
              {days.map((d) => (
                <View key={d.date} style={{ flex: 1, height: `${Math.max(d.value ? 4 : 1, (d.value / max) * 100)}%`, backgroundColor: d.value ? c.primary : c.border, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
              ))}
            </View>
            <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <Txt side="shop" muted size={11}>{days[0]?.date.slice(5)}</Txt>
              <Txt side="shop" muted size={11}>Best day: {naira(max === 1 && !days.some((d) => d.value) ? 0 : max)}</Txt>
              <Txt side="shop" muted size={11}>{days[days.length - 1]?.date.slice(5)}</Txt>
            </Row>
          </Card>

          {shown.length > 1 ? (
            <Card side="shop" style={{ marginTop: 12 }}>
              <Txt side="shop" weight="800" style={{ marginBottom: 6 }}>By branch</Txt>
              {shown.map((r, i) => (
                <View key={r.id}>
                  {i ? <Divider /> : null}
                  <Row style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Txt side="shop" weight="600">{r.name}</Txt>
                      <Txt side="shop" muted size={12}>{r.orders} orders · {r.completed} completed · {r.cancelled} cancelled</Txt>
                    </View>
                    <Txt side="shop" weight="700">{naira(r.revenue)}</Txt>
                  </Row>
                </View>
              ))}
            </Card>
          ) : null}

          {!branch && activity.data ? (
            <Card side="shop" style={{ marginTop: 12 }}>
              <Txt side="shop" weight="800">Customer activity</Txt>
              <Txt side="shop" muted size={12} style={{ marginBottom: 6 }}>What your branch logins have been buying on Closebuy.</Txt>
              {!activity.data.branches.length ? <Txt side="shop" muted size={13}>No branch logins yet. Create one under Branches and their purchases show up here.</Txt> : null}
              {activity.data.branches.map((b, i) => (
                <View key={b.id} style={{ marginTop: i ? 12 : 4 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt side="shop" weight="700" style={{ flex: 1 }}>{b.name}</Txt>
                    <Txt side="shop" muted size={12}>{b.orders} purchase{b.orders === 1 ? '' : 's'} · {naira(b.spent)}</Txt>
                  </Row>
                  {!b.recent.length ? <Txt side="shop" muted size={13}>Hasn’t bought anything yet.</Txt> : null}
                  {b.recent.slice(0, 5).map((r) => (
                    <View key={r.id} style={{ paddingVertical: 6 }}>
                      <Txt side="shop" size={13} numberOfLines={1}>{r.items || '—'}</Txt>
                      <Txt side="shop" muted size={12}>{new Date(r.date).toLocaleDateString()} · {r.store} · {naira(r.total)} · {r.status}</Txt>
                    </View>
                  ))}
                </View>
              ))}
            </Card>
          ) : null}
          <View style={{ height: 16 }} />
        </>
      ) : null}
    </Screen>
  );
}
