'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, CalendarPlus, Clock, Home, Loader2, MapPin, MessageSquare, Repeat, Store } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { googleCalendarLink } from '@/lib/booking-calendar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { naira, whenLabel } from '@/lib/booking-time';
import { BookingStatusBadge } from '@/components/services/BookingStatusBadge';
import { MoveDialog } from '@/components/services/MoveDialog';
import { BookingReview } from '@/components/reviews/BookingReview';
import { useLiveRefresh } from '@/hooks/use-live-refresh';

type Booking = {
  id: string; serviceId: string; providerId: string; providerName: string; providerSlug: string; providerAddress: string; serviceName: string; startsAt: string; endsAt: string; location: 'shop' | 'home';
  address: string | null; total: number; status: string; completionCode: string; canCancelFree: boolean; movedByProvider: boolean; respondBy: string | null;
  paid: number; due: number; deposit: boolean; seriesId: string | null; payAt: number | null;
};

/** A customer's bookings: upcoming first, with the code to give the provider, and cancel / move. */
export default function MyBookingsPage() {
  const { user, loading } = useAuth();
  const [list, setList] = useState<Booking[] | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [moving, setMoving] = useState<Booking | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/bookings', { cache: 'no-store' });
    setList(res.ok ? (await res.json()).bookings : []);
  }, []);
  useLiveRefresh(load);
  useEffect(() => { if (user) load(); else if (!loading) setList([]); }, [user, loading, load]);

  if (!loading && !user) return <p className="py-16 text-center">Please <Link className="underline" href="/auth/login?callbackUrl=/bookings">sign in</Link> to see your bookings.</p>;
  if (!list) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  const upcoming = list.filter((b) => b.status === 'Scheduled' || b.status === 'Requested' || b.status === 'Confirmed').sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const past = list.filter((b) => !upcoming.includes(b));
  return (
    <div className="container mx-auto max-w-3xl space-y-6 py-2">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><CalendarCheck className="h-6 w-6 text-primary" />My bookings</h1>
      {list.length === 0 && (
        <Card><CardContent className="py-10 text-center text-muted-foreground">No bookings yet. Services you book from a store show up here.</CardContent></Card>
      )}
      {upcoming.length > 0 && <section className="space-y-3"><h2 className="font-semibold">Upcoming</h2>{upcoming.map((b) => <Row key={b.id} b={b} onCancel={() => setCancelling(b)} onMove={() => setMoving(b)} />)}</section>}
      {past.length > 0 && <section className="space-y-3"><h2 className="font-semibold">Past</h2>{past.map((b) => <Row key={b.id} b={b} />)}</section>}
      {cancelling && <CancelDialog b={cancelling} onDone={() => { setCancelling(null); load(); }} />}
      {moving && <MoveDialog b={moving} onDone={() => { setMoving(null); load(); }} />}
    </div>
  );
}

function Row({ b, onCancel, onMove }: { b: Booking; onCancel?: () => void; onMove?: () => void }) {
  const start = new Date(b.startsAt).getTime();
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-base">{b.serviceName}</CardTitle>
          <p className="text-sm text-muted-foreground">{b.providerName}{b.seriesId && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"><Repeat className="h-3 w-3" />Repeat booking</span>}</p>
        </div>
        <BookingStatusBadge status={b.status} />
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{whenLabel(start)}</span>
          <span className="flex items-center gap-1">{b.location === 'home' ? <Home className="h-3.5 w-3.5" /> : <Store className="h-3.5 w-3.5" />}{b.location === 'home' ? b.address : b.providerAddress || 'At their place of work'}</span>
          <span>{naira(b.total)}{b.deposit && b.status !== 'Scheduled' && b.due > 0 ? ` (${naira(b.paid)} paid)` : ''}</span>
        </div>
        {b.status === 'Confirmed' && b.completionCode && (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
            <p className="text-xs text-muted-foreground">Your code: give it to the provider only when the job is done</p>
            <p className="font-mono text-2xl font-bold tracking-[0.3em]">{b.completionCode}</p>
          </div>
        )}
        {b.status === 'Scheduled' && b.payAt && (
          <p className="text-xs text-muted-foreground">This time is held for you. {naira(b.deposit ? Math.round(b.total * 40) / 100 : b.total)} will be taken from your wallet on {whenLabel(b.payAt)}; if your wallet is short then, you have until 12 hours before to top up.</p>
        )}
        {b.status === 'Confirmed' && b.due > 0 && <p className="text-xs text-muted-foreground">The other {naira(b.due)} is taken from your wallet when you give your code at the end. Keep it in your wallet.</p>}
        {b.status === 'Requested' && b.respondBy && <p className="text-xs text-muted-foreground">Waiting for the provider to accept by {whenLabel(new Date(b.respondBy).getTime())}. If they don&apos;t, you&apos;re refunded in full.</p>}
        {b.movedByProvider && b.status === 'Confirmed' && <p className="text-xs text-muted-foreground">{b.providerName} moved this booking. If the new time doesn&apos;t suit you, you can cancel for a full refund.</p>}
        {b.status === 'Completed' && <BookingReview bookingId={b.id} providerName={b.providerName} />}
        {(onCancel || onMove) && (
          <div className="flex gap-2">
            {onMove && (b.canCancelFree || b.status === 'Requested' || b.status === 'Scheduled') && <Button size="sm" variant="outline" onClick={onMove}>Change time</Button>}
            {onCancel && <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>}
            {b.status === 'Confirmed' && <CalendarMenu b={b} />}
            <Button size="sm" variant="ghost" asChild><Link href={`/messages?booking=${b.id}`}><MessageSquare className="mr-1 h-3.5 w-3.5" />Message</Link></Button>
            {b.location === 'shop' && <Button size="sm" variant="ghost" asChild><Link href={`/services/p/${b.providerSlug}`}><MapPin className="mr-1 h-3.5 w-3.5" />{b.providerName}</Link></Button>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** "Add to calendar": a file for Apple / Outlook calendars, or straight into Google Calendar. */
function CalendarMenu({ b }: { b: Booking }) {
  const where = b.location === 'home' ? b.address ?? '' : b.providerAddress;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="sm" variant="ghost"><CalendarPlus className="mr-1 h-3.5 w-3.5" />Add to calendar</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem asChild><a href={`/api/bookings/${b.id}/calendar`} download>Apple, Outlook or other (.ics)</a></DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={googleCalendarLink({ id: b.id, serviceName: b.serviceName, with: b.providerName, startsAt: new Date(b.startsAt).getTime(), endsAt: new Date(b.endsAt).getTime(), where })} target="_blank" rel="noreferrer">Google Calendar</a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CancelDialog({ b, onDone }: { b: Booking; onDone: () => void }) {
  const { toast } = useToast();
  const [terms, setTerms] = useState<{ refund: number; providerKeeps: number; late: boolean } | null>(null);
  const [series, setSeries] = useState<{ sessions: number; refund: number; providerKeeps: number } | null>(null);
  const [busy, setBusy] = useState<'one' | 'all' | null>(null);
  useEffect(() => { fetch(`/api/bookings/${b.id}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => { setTerms(d.terms); setSeries(d.series ?? null); }); }, [b.id]);
  const go = async (all: boolean) => {
    setBusy(all ? 'all' : 'one');
    const res = await fetch(`/api/bookings/${b.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'cancel', series: all }) });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) { toast({ title: 'Could not cancel', description: data.error, variant: 'destructive' }); return; }
    window.dispatchEvent(new Event('wallet:updated'));
    toast({ title: data.cancelled > 1 ? `${data.cancelled} sessions cancelled` : 'Booking cancelled', description: data.refund ? `${naira(data.refund)} is back in your wallet.` : undefined });
    onDone();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onDone()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cancel this booking?</DialogTitle>
          <DialogDescription>{b.serviceName}, {whenLabel(new Date(b.startsAt).getTime())}</DialogDescription>
        </DialogHeader>
        {!terms ? <Loader2 className="h-5 w-5 animate-spin" /> : terms.late ? (
          <p className="text-sm">It&apos;s less than 24 hours to your booking, so the provider keeps {naira(terms.providerKeeps)}. You get <strong>{naira(terms.refund)}</strong> back.</p>
        ) : terms.refund ? (
          <p className="text-sm">You get the full <strong>{naira(terms.refund)}</strong> back in your wallet.</p>
        ) : (
          <p className="text-sm">Nothing has been paid for this session yet, so there&apos;s nothing to refund.</p>
        )}
        {series && <p className="text-sm text-muted-foreground">This is a repeat booking. You can cancel just this session, or this and the {series.sessions - 1} after it{series.refund ? ` (${naira(series.refund)} back in all)` : ''}.</p>}
        <DialogFooter className="gap-2 sm:flex-wrap">
          <Button variant="outline" onClick={onDone}>Keep booking</Button>
          <Button variant="destructive" disabled={!terms || !!busy} onClick={() => go(false)}>{busy === 'one' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{series ? 'Cancel this session' : 'Cancel booking'}</Button>
          {series && <Button variant="destructive" disabled={!!busy} onClick={() => go(true)}>{busy === 'all' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Cancel this and later</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
