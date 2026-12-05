'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { naira } from '@/lib/booking-time';
import { cn } from '@/lib/utils';

type Earnings = {
  days: number; earned: number; fees: number; jobs: number; noShows: number; cancelled: number; held: number; upcomingJobs: number; repeatCustomers: number;
  byDay: { date: string; earned: number }[]; byService: { name: string; jobs: number; earned: number }[];
};

/** A professional's earnings: what's been paid in, per day and per service, and what's held for jobs to come. */
export default function ProviderEarningsPage() {
  const [days, setDays] = useState(30);
  const [e, setE] = useState<Earnings | null>(null);
  useEffect(() => {
    setE(null);
    fetch(`/api/provider/earnings?days=${days}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => setE(d.earnings ?? null));
  }, [days]);
  const max = Math.max(1, ...(e?.byDay.map((d) => d.earned) ?? [1]));
  const stat = (label: string, value: string | number, hint?: string) => (
    <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value}</p>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</CardContent></Card>
  );
  return (
    <div className="container mx-auto max-w-4xl space-y-4 py-2">
      <Link href="/provider/dashboard" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Dashboard</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Wallet className="h-6 w-6 text-primary" />Earnings</h1>
        <div className="flex gap-1 rounded-lg border p-1" role="tablist" aria-label="Period">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" role="tab" aria-selected={days === d} onClick={() => setDays(d)} className={cn('rounded-md px-3 py-1 text-sm', days === d ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-muted')}>{d} days</button>
          ))}
        </div>
      </div>
      {!e ? <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {stat('Paid to your wallet', naira(e.earned), e.fees ? `after ${naira(e.fees)} Closebuy fee` : undefined)}
            {stat('Jobs done', e.jobs)}
            {stat('Held for upcoming jobs', naira(e.held), `${e.upcomingJobs} booked`)}
            {stat('Repeat customers', e.repeatCustomers, 'booked you more than once')}
          </div>
          <Card>
            <CardHeader><CardTitle className="text-lg">Paid in, last {e.days} days</CardTitle></CardHeader>
            <CardContent>
              <div className="flex h-36 items-end gap-0.5" aria-label={`Earnings per day, ${naira(e.earned)} in total`}>
                {e.byDay.map((d) => (
                  <div key={d.date} title={`${d.date}: ${naira(d.earned)}`} className={cn('flex-1 rounded-t-sm', d.earned ? 'bg-primary' : 'bg-muted')} style={{ height: `${Math.max(d.earned ? 4 : 1, (d.earned / max) * 100)}%` }} />
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{e.byDay[0]?.date.slice(5)}</span><span>{e.byDay.at(-1)?.date.slice(5)}</span></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-lg">By service</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {!e.byService.length && <p className="text-sm text-muted-foreground">Nothing paid in yet in this period.</p>}
              {e.byService.map((s) => (
                <div key={s.name} className="flex justify-between py-2 text-sm"><span>{s.name} <span className="text-muted-foreground">· {s.jobs} job{s.jobs === 1 ? '' : 's'}</span></span><span className="font-semibold">{naira(s.earned)}</span></div>
              ))}
            </CardContent>
          </Card>
          {(e.noShows > 0 || e.cancelled > 0) && <p className="text-sm text-muted-foreground">In this period: {e.cancelled} cancelled, {e.noShows} no-show{e.noShows === 1 ? '' : 's'}.</p>}
          <p className="text-sm text-muted-foreground">Withdraw what&apos;s in your wallet to your bank from your <Link href="/wallet" className="underline">wallet</Link>.</p>
        </>
      )}
    </div>
  );
}
