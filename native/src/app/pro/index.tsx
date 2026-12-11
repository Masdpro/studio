import { router, Stack } from 'expo-router';
import { BarChart3, CalendarCheck, ChevronRight, Clock, MessageSquare, Scissors, Store, Wallet } from 'lucide-react-native';
import { QuickTour, TourButton, useQuickTour } from '@/components/QuickTour';
import { SetupChecklist } from '@/components/SetupChecklist';
import { ApprovalBanner, Stat } from '@/components/Stat';
import { ReviewList, ReviewScore, type ReviewItem, type ReviewSummary } from '@/components/Reviews';
import { Card, ErrorNote, ListItem, Loading, Row, Screen, Txt } from '@/components/ui';
import { useRoleApproval } from '@/lib/business';
import { when } from '@/lib/format';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';
import { naira } from '@/lib/theme';

type Summary = { provider: { businessName: string; slug: string }; services: number; servicesWithoutPhotos: number; requests: number; upcoming: { id: string; serviceName: string; startsAt: number; status: string }[]; completedThisMonth: number; earnedThisMonth: number };

export default function ProHome() {
  const c = useColors('book');
  const tour = useQuickTour('provider');
  const approval = useRoleApproval('provider');
  const q = useGet<{ summary: Summary }>(['pro-summary'], '/api/provider/summary', { refetchInterval: 30000 });
  const s = q.data?.summary;
  const { user } = useSession();
  const reviews = useGet<{ summary: ReviewSummary; reviews: ReviewItem[] }>(['provider-reviews', user?.id], user ? `/api/providers/${user.id}/reviews?limit=10` : null);
  const settings = useGet<{ settings: { weeklyHours: Record<string, unknown[]> } }>(['pro-settings'], '/api/provider/settings');
  const hasHours = Object.values(settings.data?.settings.weeklyHours ?? {}).some((p) => p.length > 0);
  const chev = <ChevronRight color={c.muted} size={18} />;
  const icon = (I: typeof Clock) => <I color={c.text} size={20} />;
  return (
    <Screen side="book" edges={[]} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Stack.Screen options={{ title: s?.provider.businessName ?? 'My business', headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerRight: () => <TourButton kind="provider" /> }} />
      <QuickTour kind="provider" visible={tour.open} onClose={tour.close} />
      {q.isLoading ? <Loading side="book" /> : null}
      <ErrorNote error={q.error} onRetry={q.refetch} />
      <ApprovalBanner side="book" status={approval?.approvalStatus} note={approval?.approvalNote} onPress={() => router.push('/verification')} />
      {s ? (
        <SetupChecklist
          side="book"
          style={{ marginTop: 12 }}
          title="Set up your business"
          subtitle="Finish these and customers near you can book you."
          steps={[
            { label: 'Add your first service', detail: 'Name, price and how long it takes, with photos of your work', done: s.services > 0, onPress: () => router.push('/pro/services'), main: true },
            { label: 'Set your hours', detail: 'Customers only see times you’re free', done: hasHours, onPress: () => router.push('/pro/hours') },
            { label: 'Verify your identity', detail: 'Your ID and a quick selfie', done: !!approval?.documentsComplete || approval?.approvalStatus === 'approved', onPress: () => router.push('/verification') },
            { label: 'Get approved', detail: 'We review it, usually within a day', done: approval?.approvalStatus === 'approved' },
          ]}
        />
      ) : null}
      {s ? (
        <>
          <Row style={{ flexWrap: 'wrap', marginTop: 12 }} gap={10}>
            <Stat side="book" label="To answer" value={s.requests} tone={s.requests ? 'warn' : undefined} />
            <Stat side="book" label="Earned this month" value={naira(s.earnedThisMonth)} />
            <Stat side="book" label="Jobs done this month" value={s.completedThisMonth} />
            <Stat side="book" label="Services live" value={s.services} />
          </Row>
          {s.upcoming.length ? (
            <Card side="book" style={{ marginTop: 16 }}>
              <Txt side="book" weight="700" muted size={12} style={{ marginBottom: 6 }}>COMING UP</Txt>
              {s.upcoming.map((b) => (
                <ListItem key={b.id} title={b.serviceName} detail={`${when(b.startsAt)}${b.status === 'Requested' ? ' · needs your answer' : ''}`} onPress={() => router.push('/pro/bookings')} right={chev} />
              ))}
            </Card>
          ) : null}
          {s.servicesWithoutPhotos ? <Txt side="book" muted size={13} style={{ marginTop: 12 }}>{s.servicesWithoutPhotos} service{s.servicesWithoutPhotos === 1 ? ' has' : 's have'} no photos yet. Customers book more when they can see your work.</Txt> : null}
          <Card side="book" style={{ marginTop: 16 }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <Txt side="book" weight="700" muted size={12}>YOUR REVIEWS</Txt>
              <ReviewScore side="book" summary={reviews.data?.summary} />
            </Row>
            <ReviewList side="book" reviews={reviews.data?.reviews ?? []} empty={reviews.data?.summary.total ? 'No comments yet.' : 'No reviews yet. Customers can review you once you’ve entered their code at the end of a job.'} />
          </Card>
          <Card side="book" style={{ marginTop: 16 }}>
            <ListItem icon={icon(CalendarCheck)} title="Bookings" detail={s.requests ? `${s.requests} waiting for you` : 'Accept, finish and manage'} onPress={() => router.push('/pro/bookings')} right={chev} />
            <ListItem icon={icon(Scissors)} title="Services and photos" onPress={() => router.push('/pro/services')} right={chev} />
            <ListItem icon={icon(Clock)} title="Opening hours and days off" onPress={() => router.push('/pro/hours')} right={chev} />
            <ListItem icon={icon(Store)} title="Business details" onPress={() => router.push('/pro/profile')} right={chev} />
            <ListItem icon={icon(BarChart3)} title="Earnings" detail="Per day and per service" onPress={() => router.push('/pro/earnings')} right={chev} />
            <ListItem icon={icon(MessageSquare)} title="Messages" detail="Questions from customers" onPress={() => router.push('/messages')} right={chev} />
            <ListItem icon={icon(Wallet)} title="Withdrawals" onPress={() => router.push('/withdraw')} right={chev} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
