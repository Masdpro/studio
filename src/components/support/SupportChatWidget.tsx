'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Headset, Loader2, MessageCircle, MessageSquare, Plus, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

type Line = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string };
type Ticket = { ticket: { id: string; number: string; status: 'open' | 'closed' } | null; messages?: Line[] };
type Case = { id: string; number: string; status: 'open' | 'closed'; lastAt: string; last: { body: string; mine: boolean } | null; unread: number };
type Convo = { id: string; withName: string; withImage: string | null; last: { body: string; mine: boolean; at: string } | null; unread: boolean };
type Item = { kind: 'support'; at: string; c: Case } | { kind: 'message'; at: string; m: Convo };

// Pages with their own chat or a form that the button would cover.
const HIDDEN = ['/auth', '/checkout', '/messages', '/support', '/admin'];
const SUGGESTIONS = ['Where is my order?', 'I need a refund', 'A problem with my delivery', 'Help with my account'];

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const when = (iso: string) => {
  const d = new Date(iso);
  return new Date().toDateString() === d.toDateString() ? time(iso) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};
const getJson = (url: string) => fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

/**
 * The floating chat button on every page (the website side of the phone app's chat button). Opens your
 * chats in one list, newest first: chats with Closebuy support (each its own conversation, open or closed)
 * and with businesses and customers. Support chats open right here; other chats open on the Messages page.
 */
export function SupportChatWidget() {
  const pathname = usePathname() ?? '/';
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  // null: the list. { id: null }: a new (or the open) support chat. { id }: that support chat.
  const [view, setView] = useState<{ id: string | null } | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [cases, setCases] = useState<Case[] | null>(null);
  const [convos, setConvos] = useState<Convo[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const hidden = HIDDEN.some((p) => pathname === p || pathname.startsWith(p + '/'));

  const loadList = useCallback(async () => {
    const [m, s] = await Promise.all([getJson('/api/messages'), getJson('/api/support/ticket?list=1')]);
    if (m?.conversations) setConvos(m.conversations);
    if (s?.cases) setCases(s.cases);
  }, []);
  const loadChat = useCallback(async () => {
    if (!view) return;
    const d = await getJson(`/api/support/ticket${view.id ? `?t=${encodeURIComponent(view.id)}` : ''}`);
    if (d) setTicket(d);
  }, [view]);

  // The list (and the dot on the button) refreshes while closed too; an open chat refreshes faster.
  useEffect(() => {
    if (!user || hidden) return;
    const run = () => (open && view ? loadChat() : loadList());
    run();
    const t = setInterval(run, open ? 8000 : 30000);
    return () => clearInterval(t);
  }, [user, hidden, open, view, loadChat, loadList]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [ticket?.messages?.length, view]);

  if (hidden) return null;

  const openChat = (id: string | null) => { setTicket(null); setErr(null); setText(''); setView({ id }); };
  const back = () => { setView(null); setTicket(null); loadList(); };

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setErr(null);
    const r = await fetch('/api/support/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body, ticketId: ticket?.ticket?.id }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(d.error ?? 'Not sent. Check your connection and try again.');
    setText(''); setTicket(d);
    if (d.ticket?.id && d.ticket.id !== view?.id) setView({ id: d.ticket.id });
  };

  const openCase = cases?.find((c) => c.status === 'open');
  const items: Item[] = [
    ...(cases ?? []).map((c): Item => ({ kind: 'support', at: c.lastAt, c })),
    ...(convos ?? []).map((m): Item => ({ kind: 'message', at: m.last?.at ?? '1970-01-01', m })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const dot = (cases ?? []).some((c) => c.unread) || (convos ?? []).some((m) => m.unread);
  const lines = ticket?.messages ?? [];
  const closed = ticket?.ticket?.status === 'closed';
  const first = user?.name?.split(' ')[0];

  return (
    <>
      <button
        type="button"
        aria-label={open ? 'Close chat' : 'Open chat'}
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-white/40 bg-primary/75 text-primary-foreground shadow-lg backdrop-blur-md transition hover:bg-primary sm:right-6 md:bottom-6"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!open && dot ? <span className="absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-white bg-red-500" /> : null}
      </button>

      {open ? (
        <div className="fixed inset-x-3 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-50 flex h-[min(560px,calc(100dvh-14rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl sm:inset-x-auto sm:right-6 sm:w-[380px] md:bottom-24">
          <div className="flex items-center gap-3 border-b px-4 py-3">
            {view ? (
              <button type="button" aria-label="All chats" onClick={back} className="-ml-1 rounded-full p-1.5 hover:bg-muted"><ArrowLeft className="h-4 w-4" /></button>
            ) : null}
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">{view ? <Headset className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}</div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">{view ? 'Closebuy support' : 'Chats'}</p>
              <p className="truncate text-xs text-muted-foreground">
                {view ? (ticket?.ticket ? `Case ${ticket.ticket.number}${closed ? ' · closed' : ''}` : 'New chat') : 'Support and your conversations'}
              </p>
            </div>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)} className="rounded-full p-1.5 hover:bg-muted"><X className="h-4 w-4" /></button>
          </div>

          {!user ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <Headset className="h-8 w-8 text-muted-foreground" />
              <p className="font-semibold">Talk to our team</p>
              <p className="text-sm text-muted-foreground">Sign in so we can look at your orders and reply to you.</p>
              <Button asChild><Link href={`/auth/login?callbackUrl=${encodeURIComponent(pathname)}`}>Sign in</Link></Button>
            </div>
          ) : !view ? (
            <div className="flex-1 overflow-y-auto">
              <button type="button" onClick={() => openChat(openCase?.id ?? null)} className="m-3 flex w-[calc(100%-1.5rem)] items-center gap-3 rounded-xl border bg-primary/10 p-3 text-left hover:bg-primary/15">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{openCase ? <Headset className="h-5 w-5" /> : <Plus className="h-5 w-5" />}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{openCase ? 'Continue your support chat' : 'Chat with Closebuy support'}</span>
                  <span className="block truncate text-xs text-muted-foreground">{openCase ? `Case ${openCase.number} is open` : 'Orders, payments, delivery or your account'}</span>
                </span>
              </button>
              {!cases || !convos ? <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin text-primary" /> : null}
              {cases && convos && !items.length ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  <MessageSquare className="mx-auto mb-2 h-7 w-7" />
                  No chats yet. Chat with our team above, or ask a professional a question from their page.
                </div>
              ) : null}
              {items.map((it) =>
                it.kind === 'support' ? (
                  <button key={`s${it.c.id}`} type="button" onClick={() => openChat(it.c.id)} className="flex w-full items-center gap-3 border-t px-4 py-3 text-left hover:bg-muted/60">
                    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', it.c.status === 'open' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}><Headset className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className={cn('truncate text-sm', it.c.unread ? 'font-bold' : 'font-medium')}>Closebuy support</span>
                        <span className="text-[11px] text-muted-foreground">{it.c.number}</span>
                        <span className={cn('rounded-full px-1.5 text-[10px] font-semibold', it.c.status === 'open' ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground')}>{it.c.status === 'open' ? 'Open' : 'Closed'}</span>
                        <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{when(it.c.lastAt)}</span>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{it.c.last ? `${it.c.last.mine ? 'You: ' : ''}${it.c.last.body}` : ''}</span>
                    </span>
                    {it.c.unread ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" /> : null}
                  </button>
                ) : (
                  <Link key={`m${it.m.id}`} href={`/messages?c=${it.m.id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 border-t px-4 py-3 hover:bg-muted/60">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">{it.m.withName.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className={cn('truncate text-sm', it.m.unread ? 'font-bold' : 'font-medium')}>{it.m.withName}</span>
                        {it.m.last ? <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{when(it.m.last.at)}</span> : null}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{it.m.last ? `${it.m.last.mine ? 'You: ' : ''}${it.m.last.body}` : 'No messages yet'}</span>
                    </span>
                    {it.m.unread ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" /> : null}
                  </Link>
                ),
              )}
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                {view.id && !ticket ? <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-primary" /> : null}
                <Bubble mine={false} body={`Hi${first ? ` ${first}` : ''}! Tell us what you need help with: an order, a payment, a delivery, a booking or your account. A member of our team will reply here.`} />
                {lines.map((m) => <Bubble key={m.id} mine={m.sender === 'user'} auto={m.sender === 'ai'} body={m.body} at={m.createdAt} />)}
                <div ref={endRef} />
              </div>
              {closed ? (
                <div className="space-y-2 border-t p-3 text-center">
                  <p className="text-xs text-muted-foreground">This chat is closed.</p>
                  <Button className="w-full" onClick={() => openChat(null)}>Start a new chat</Button>
                </div>
              ) : (
                <>
                  {!ticket?.ticket && !lines.length ? (
                    <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} type="button" onClick={() => setText(`${s}: `)} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">{s}</button>
                      ))}
                    </div>
                  ) : null}
                  {err ? <p className="px-3 pb-1 text-xs text-destructive">{err}</p> : null}
                  <div className="flex items-end gap-2 border-t p-3">
                    <Textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                      placeholder="Write to our team"
                      maxLength={1500}
                      rows={1}
                      className="max-h-28 min-h-[40px] flex-1 resize-none"
                    />
                    <Button size="icon" onClick={send} disabled={busy || !text.trim()} aria-label="Send">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      ) : null}
    </>
  );
}

function Bubble({ mine, auto, body, at }: { mine: boolean; auto?: boolean; body: string; at?: string }) {
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm', mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm border bg-background')}>
        {!mine ? <p className="mb-0.5 text-[11px] font-semibold text-primary">Closebuy support{auto ? ' · automatic' : ''}</p> : null}
        {body}
        {at ? <p className={cn('mt-0.5 text-right text-[10px]', mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{time(at)}</p> : null}
      </div>
    </div>
  );
}
