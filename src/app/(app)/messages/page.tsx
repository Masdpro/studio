'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Headset, Loader2, MessageSquare, Plus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useLiveRefresh } from '@/hooks/use-live-refresh';

type Summary = { id: string; as: 'customer' | 'provider'; withName: string; withImage: string | null; providerSlug: string | null; last: { body: string; mine: boolean; at: string } | null; unread: boolean };
type Case = { id: string; number: string; status: 'open' | 'closed'; lastAt: string; last: { body: string; mine: boolean } | null; unread: number };
type Msg = { id: string; mine: boolean; body: string; bookingId: string | null; createdAt: string };

const time = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

/**
 * Messages between customers and professionals. `?c=<thread>` opens a thread; `?provider=<id>` or
 * `?booking=<id>` opens the thread with that business or about that booking (started on the first message).
 */
export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <Messages />
    </Suspense>
  );
}

function Messages() {
  const { user, loading } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const [list, setList] = useState<Summary[] | null>(null);
  const open = params.get('c');
  const startProvider = params.get('provider');
  const startBooking = params.get('booking');

  // Support chats sit in the same list, by latest activity; they open on the support page.
  const [cases, setCases] = useState<Case[]>([]);
  const load = useCallback(async () => {
    const [r, s] = await Promise.all([fetch('/api/messages', { cache: 'no-store' }), fetch('/api/support/ticket?list=1', { cache: 'no-store' }).catch(() => null)]);
    setList(r.ok ? (await r.json()).conversations : []);
    if (s?.ok) setCases((await s.json()).cases ?? []);
  }, []);
  useLiveRefresh(load);
  useEffect(() => { if (user) load(); }, [user, load]);

  // Coming from a business page or a booking: jump to the thread if there already is one.
  const [fresh, setFresh] = useState<{ withName: string } | null>(null);
  useEffect(() => {
    if (!user || open || (!startProvider && !startBooking)) return setFresh(null);
    const q = startBooking ? `booking=${startBooking}` : `provider=${startProvider}`;
    fetch(`/api/messages?${q}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.conversationId) router.replace(`/messages?c=${d.conversationId}`);
        else setFresh({ withName: d.withName ?? 'them' });
      });
  }, [user, open, startProvider, startBooking, router]);

  if (!loading && !user) return <p className="py-16 text-center">Please <Link className="underline" href="/auth/login?callbackUrl=/messages">sign in</Link> to see your messages.</p>;
  if (!list) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  const threadOpen = !!open || !!fresh;
  const openCase = cases.find((c) => c.status === 'open');
  const items = [
    ...cases.map((c) => ({ kind: 'support' as const, at: c.lastAt, c })),
    ...list.map((m) => ({ kind: 'message' as const, at: m.last?.at ?? '1970-01-01', m })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  return (
    <div className="container mx-auto max-w-5xl py-2">
      <h1 className={cn('mb-4 flex items-center gap-2 text-2xl font-bold', threadOpen && 'hidden md:flex')}><MessageSquare className="h-6 w-6 text-primary" />Chats</h1>
      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <div className={cn('space-y-2', threadOpen && 'hidden md:block')}>
          <Link href={openCase ? `/support?t=${openCase.id}` : '/support'} className="flex w-full items-center gap-3 rounded-xl border bg-primary/10 p-3 hover:bg-primary/15">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{openCase ? <Headset className="h-5 w-5" /> : <Plus className="h-5 w-5" />}</span>
            <span className="min-w-0">
              <span className="block font-semibold">{openCase ? 'Continue your support chat' : 'Chat with Closebuy support'}</span>
              <span className="block truncate text-sm text-muted-foreground">{openCase ? `Case ${openCase.number} is open` : 'Orders, payments, delivery or your account'}</span>
            </span>
          </Link>
          {items.length === 0 && (
            <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No chats yet. Ask a professional a question from their page, or message them about a booking.</CardContent></Card>
          )}
          {items.map((it) => it.kind === 'support' ? (
            <Link key={`s${it.c.id}`} href={`/support?t=${it.c.id}`} className="flex w-full items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', it.c.status === 'open' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}><Headset className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn('truncate', it.c.unread ? 'font-bold' : 'font-medium')}>Closebuy support <span className="text-xs font-normal text-muted-foreground">{it.c.number}</span></span>
                  <span className="shrink-0 text-xs text-muted-foreground">{time(it.c.lastAt)}</span>
                </span>
                <span className={cn('block truncate text-sm', it.c.unread ? 'text-foreground' : 'text-muted-foreground')}>{it.c.last ? `${it.c.last.mine ? 'You: ' : ''}${it.c.last.body}` : ''}</span>
                <span className={cn('text-[11px] uppercase tracking-wider', it.c.status === 'open' ? 'text-primary' : 'text-muted-foreground')}>{it.c.status === 'open' ? 'Open' : 'Closed'}</span>
              </span>
              {it.c.unread ? <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
            </Link>
          ) : ((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => router.push(`/messages?c=${c.id}`)}
              className={cn('flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-muted/50', open === c.id && 'border-primary bg-primary/5')}
            >
              <Avatar name={c.withName} image={c.withImage} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn('truncate', c.unread ? 'font-bold' : 'font-medium')}>{c.withName}</span>
                  {c.last && <span className="shrink-0 text-xs text-muted-foreground">{time(c.last.at)}</span>}
                </span>
                <span className={cn('block truncate text-sm', c.unread ? 'text-foreground' : 'text-muted-foreground')}>{c.last ? `${c.last.mine ? 'You: ' : ''}${c.last.body}` : 'No messages yet'}</span>
                {c.as === 'provider' && <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Customer</span>}
              </span>
              {c.unread && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
            </button>
          ))(it.m))}
        </div>
        <div className={cn(!threadOpen && 'hidden md:block')}>
          {open ? (
            <Thread key={open} id={open} onChanged={load} />
          ) : fresh ? (
            <NewThread withName={fresh.withName} providerId={startProvider} bookingId={startBooking} onStarted={(id) => { load(); router.replace(`/messages?c=${id}`); }} />
          ) : (
            <Card className="hidden h-full md:block"><CardContent className="flex h-full min-h-[300px] items-center justify-center text-sm text-muted-foreground">Choose a conversation.</CardContent></Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Avatar({ name, image }: { name: string; image: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (image) return <img src={image} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />;
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 font-semibold text-primary">{name.slice(0, 1).toUpperCase()}</span>;
}

function Composer({ onSend, placeholder }: { onSend: (body: string) => Promise<boolean>; placeholder: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const ok = await onSend(text);
    setBusy(false);
    if (ok) setText('');
  };
  return (
    <div className="flex items-end gap-2 border-t p-3">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
        rows={1}
        maxLength={1000}
        placeholder={placeholder}
        className="max-h-40 min-h-[44px] resize-none"
        aria-label="Message"
      />
      <Button size="icon" className="h-11 w-11 shrink-0" onClick={send} disabled={busy || !text.trim()} aria-label="Send">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    </div>
  );
}

const SAFETY = 'Keep payments in Closebuy: your money is protected until the job is done.';

function Thread({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { toast } = useToast();
  const [data, setData] = useState<{ conversation: Summary; messages: Msg[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const seen = useRef(-1);
  const load = useCallback(async () => {
    const r = await fetch(`/api/messages/${id}`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setError(d.error ?? 'Could not open this conversation.');
    // Something new (or first open, which marks it read): refresh the list and the unread badge.
    if (seen.current !== d.messages.length) {
      seen.current = d.messages.length;
      window.dispatchEvent(new Event('messages:updated'));
      onChanged();
    }
    setData(d);
  }, [id, onChanged]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.messages.length]);

  if (error) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{error}</CardContent></Card>;
  if (!data) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  const c = data.conversation;
  return (
    <Card className="flex h-[calc(100dvh-12rem)] min-h-[420px] flex-col overflow-hidden md:h-[70vh]">
      <div className="flex items-center gap-3 border-b p-3">
        <Link href="/messages" className="md:hidden" aria-label="All messages"><ArrowLeft className="h-5 w-5" /></Link>
        <Avatar name={c.withName} image={c.withImage} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.withName}</p>
          {c.as === 'customer' && c.providerSlug && <Link href={`/services/p/${c.providerSlug}`} className="text-xs text-primary hover:underline">View their page</Link>}
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        <p className="mx-auto max-w-sm rounded-lg bg-muted/60 px-3 py-2 text-center text-xs text-muted-foreground">{SAFETY}</p>
        {data.messages.map((m) => (
          <div key={m.id} className={cn('flex', m.mine ? 'justify-end' : 'justify-start')}>
            <div className={cn('max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm', m.mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted')}>
              {m.bookingId && <span className={cn('mb-0.5 block text-[11px]', m.mine ? 'text-primary-foreground/80' : 'text-muted-foreground')}>About a booking</span>}
              {m.body}
              <span className={cn('mt-0.5 block text-right text-[10px]', m.mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{time(m.createdAt)}</span>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <Composer
        placeholder={`Message ${c.withName}`}
        onSend={async (body) => {
          const r = await fetch(`/api/messages/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) {
            toast({ title: 'Not sent', description: d.error, variant: 'destructive' });
            return false;
          }
          await load();
          return true;
        }}
      />
    </Card>
  );
}

function NewThread({ withName, providerId, bookingId, onStarted }: { withName: string; providerId: string | null; bookingId: string | null; onStarted: (id: string) => void }) {
  const { toast } = useToast();
  return (
    <Card className="flex min-h-[320px] flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b p-3">
        <Link href="/messages" className="md:hidden" aria-label="All messages"><ArrowLeft className="h-5 w-5" /></Link>
        <Avatar name={withName} image={null} />
        <p className="font-semibold">{withName}</p>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <p>{bookingId ? 'Send a message about this booking.' : `Ask ${withName} anything before you book: what's included, timing, prices.`}</p>
        <p className="text-xs">{SAFETY}</p>
      </div>
      <Composer
        placeholder={`Message ${withName}`}
        onSend={async (body) => {
          const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body, providerId: bookingId ? undefined : providerId, bookingId: bookingId ?? undefined }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) {
            toast({ title: 'Not sent', description: d.error, variant: 'destructive' });
            return false;
          }
          onStarted(d.conversationId);
          return true;
        }}
      />
    </Card>
  );
}
