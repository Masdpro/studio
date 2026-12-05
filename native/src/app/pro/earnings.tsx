import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Stat } from '@/components/Stat';
import { Card, Chip, Divider, ErrorNote, Loading, Row, Screen, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useColors } from '@/lib/side';
import { naira } from '@/lib/theme';

type Earnings = {
  days: number; earned: number; fees: number; jobs: number; noShows: number; cancelled: number; held: number; upcomingJobs: number; repeatCustomers: number;
  byDay: { date: string; earned: number }[]; byService: { name: string; jobs: number; earned: number }[];
};

/** What the professional has earned, per day and per service, and what's held for jobs to come. */
export default function ProEarnings() {
  const c = useColors('book');
  const [days, setDays] = useState(30);
  const q = useGet<{ earnings: Earnings }>(['pro-earnings', days], `/api/provider/earnings?days=${days}`);
  const e = q.data?.earnings;
  const max = Math.max(1, ...(e?.byDay.map((d) => d.earned) ?? [1]));
  return (
    <Screen side="book" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: 'Earnings' }} />
      <Row style={{ marginBottom: 12 }}>
        {[7, 30, 90].map((d) => <Chip side="book" key={d} label={`${d} days`} active={days === d} onPress={() => setDays(d)} />)}
      </Row>
      <ErrorNote error={q.error} onRetry={q.refetch} />
      {q.isLoading ? <Loading side="book" /> : null}
      {e ? (
        <>
          <Row style={{ flexWrap: 'wrap' }} gap={10}>
            <Stat side="book" label="Paid to your wallet" value={naira(e.earned)} />
            <Stat side="book" label="Jobs done" value={e.jobs} />
            <Stat side="book" label="Held for upcoming jobs" value={naira(e.held)} />
            <Stat side="book" label="Repeat customers" value={e.repeatCustomers} />
          </Row>
          {e.fees ? <Txt side="book" muted size={12} style={{ marginTop: 6 }}>After {naira(e.fees)} Closebuy fee. {e.upcomingJobs} job{e.upcomingJobs === 1 ? '' : 's'} booked ahead.</Txt> : null}
          <Card side="book" style={{ marginTop: 16 }}>
            <Txt side="book" weight="800" style={{ marginBottom: 10 }}>Paid in, last {e.days} days</Txt>
            <View accessibilityLabel={`Earnings per day, ${naira(e.earned)} in total`} style={{ flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 1 }}>
              {e.byDay.map((d) => <View key={d.date} style={{ flex: 1, height: `${Math.max(d.earned ? 4 : 1, (d.earned / max) * 100)}%`, backgroundColor: d.earned ? c.primary : c.border, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />)}
            </View>
            <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <Txt side="book" muted size={11}>{e.byDay[0]?.date.slice(5)}</Txt>
              <Txt side="book" muted size={11}>{e.byDay[e.byDay.length - 1]?.date.slice(5)}</Txt>
            </Row>
          </Card>
          <Card side="book" style={{ marginTop: 12 }}>
            <Txt side="book" weight="800" style={{ marginBottom: 6 }}>By service</Txt>
            {!e.byService.length ? <Txt side="book" muted size={13}>Nothing paid in yet in this period.</Txt> : null}
            {e.byService.map((s, i) => (
              <View key={s.name}>
                {i ? <Divider /> : null}
                <Row style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
                  <Txt side="book" style={{ flex: 1 }}>{s.name} <Txt side="book" muted size={13}>· {s.jobs} job{s.jobs === 1 ? '' : 's'}</Txt></Txt>
                  <Txt side="book" weight="700">{naira(s.earned)}</Txt>
                </Row>
              </View>
            ))}
          </Card>
          {e.noShows || e.cancelled ? <Txt side="book" muted size={13} style={{ marginTop: 12 }}>In this period: {e.cancelled} cancelled, {e.noShows} no-show{e.noShows === 1 ? '' : 's'}.</Txt> : null}
        </>
      ) : null}
    </Screen>
  );
}
