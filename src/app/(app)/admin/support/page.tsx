'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Bot, CheckCircle2, Headset, Loader2, RotateCcw, Send, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type Row = { id: string; number: string; status: 'open' | 'closed'; customer: string; email: string; lastAt: string; last: { sender: string; body: string } | null; unread: boolean };
type Line = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string };
type Detail = { ticket: { id: string; number: string; status: 'open' | 'closed'; createdAt: string; customer: { id: string; name: string; email: string; phone: string } }; messages: Line[] };

const when = (d: string) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** The support inbox: customers who asked for a person in Help & support. Reply here; they see it in their chat. */
export default function AdminSupportPage() {
  return <Suspense><Inbox /></Suspense>;
}

function Inbox() {
  const { toast } = useToast();
  const params = useSearchParams();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(params.get('t'));
  const [detail, setDetail] = useState<Detail | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const loadList = useCallback(async () => {
    const r = await fetch('/api/admin/support', { cache: 'no-store' });
    if (r.ok) setRows((await r.json()).tickets);
  }, []);
  const loadDetail = useCallback(async (id: string) => {
    const r = await fetch(`/api/admin/support/${id}`, { cache: 'no-store' });
    if (r.ok) setDetail(await r.json());
  }, []);

  useEffect(() => { loadList(); const t = setInterval(loadList, 10000); return () => clearInterval(t); }, [loadList]);
  useEffect(() => {
    if (!openId) return setDetail(null);
    loadDetail(openId);
    const t = setInterval(() => loadDetail(openId), 8000);
    return () => clearInterval(t);
  }, [openId, loadDetail]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [detail?.messages.length]);

  const send = async () => {
    if (!openId || !text.trim()) return;
    setBusy(true);
    const r = await fetch(`/api/admin/support/${openId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return toast({ variant: 'destructive', title: 'Not sent', description: d.error });
    setText('');
    setDetail(d);
    loadList();
  };
  const setStatus = async (status: 'open' | 'closed') => {
    if (!openId) return;
    const r = await fetch(`/api/admin/support/${openId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (r.ok) { setDetail(await r.json()); loadList(); toast({ title: status === 'closed' ? 'Case closed' : 'Case reopened' }); }
  };

  return (
    <div className="container mx-auto py-6">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold"><Headset className="h-6 w-6 text-primary" /> Support inbox</h1>
      <p className="mb-5 text-sm text-muted-foreground">Customers who asked for a person in Help &amp; support. Your reply shows in their chat and they get a notification.</p>
      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <Card className={cn('overflow-hidden', openId && 'hidden md:block')}>
          <CardHeader className="py-3"><CardTitle className="text-base">Cases</CardTitle></CardHeader>
          <CardContent className="max-h-[70vh] overflow-y-auto p-0">
            {!rows ? <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-primary" /> : null}
            {rows && !rows.length ? <p className="p-4 text-sm text-muted-foreground">No support cases yet.</p> : null}
            {rows?.map((r) => (
              <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className={cn('block w-full border-t px-4 py-3 text-left hover:bg-muted/50', openId === r.id && 'bg-muted')}>
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('truncate', r.unread ? 'font-bold' : 'font-medium')}>{r.customer}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{when(r.lastAt)}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">{r.number}</span>
                  {r.status === 'closed' ? <Badge variant="outline">Closed</Badge> : r.unread ? <Badge>New</Badge> : null}
                </div>
                {r.last ? <p className="mt-1 truncate text-sm text-muted-foreground">{r.last.sender === 'admin' ? 'You: ' : ''}{r.last.body}</p> : null}
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className={cn('flex min-h-[60vh] flex-col', !openId && 'hidden md:flex')}>
          {!detail ? (
            <div className="m-auto p-8 text-center text-sm text-muted-foreground">{openId ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : 'Choose a case.'}</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <div className="min-w-0">
                  <button type="button" className="mb-1 text-sm text-primary md:hidden" onClick={() => setOpenId(null)}>← All cases</button>
                  <p className="font-semibold">{detail.ticket.customer.name || detail.ticket.customer.email} <span className="text-sm font-normal text-muted-foreground">{detail.ticket.number}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{detail.ticket.customer.email}{detail.ticket.customer.phone ? ` · ${detail.ticket.customer.phone}` : ''}</p>
                </div>
                {detail.ticket.status === 'open'
                  ? <Button size="sm" variant="outline" onClick={() => setStatus('closed')}><CheckCircle2 className="mr-1.5 h-4 w-4" />Close case</Button>
                  : <Button size="sm" variant="outline" onClick={() => setStatus('open')}><RotateCcw className="mr-1.5 h-4 w-4" />Reopen</Button>}
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto p-4" style={{ maxHeight: '55vh' }}>
                {detail.messages.map((m) => (
                  <div key={m.id} className={cn('flex', m.sender === 'admin' ? 'justify-end' : 'justify-start')}>
                    <div className={cn('max-w-[80%] rounded-2xl px-3 py-2 text-sm', m.sender === 'admin' ? 'bg-primary text-primary-foreground' : m.sender === 'ai' ? 'border border-dashed bg-muted/40' : 'border bg-card')}>
                      <p className="mb-0.5 flex items-center gap-1 text-[11px] opacity-70">
                        {m.sender === 'ai' ? <><Bot className="h-3 w-3" /> Automatic reply</> : m.sender === 'user' ? <><User className="h-3 w-3" /> Customer</> : 'Closebuy support'} · {when(m.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    </div>
                  </div>
                ))}
                <div ref={end} />
              </div>
              <div className="flex items-end gap-2 border-t p-3">
                <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply" maxLength={1500} rows={2} className="flex-1" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
                <Button onClick={send} disabled={busy || !text.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}<span className="ml-1.5">Send</span></Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
