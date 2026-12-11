'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Headset, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

type Line = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string };
type Data = { ticket: { id: string; number: string; status: 'open' | 'closed' } | null; messages?: Line[] };

/**
 * A chat with Closebuy's team (the website side of the app's support chat). `?t=<id>` shows that chat;
 * otherwise the open chat, or a new one. Closed chats are read-only.
 */
export default function SupportPage() {
  return (
    <Suspense fallback={<Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-primary" />}>
      <Support />
    </Suspense>
  );
}

function Support() {
  const { user, loading } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const t = params.get('t');
  const [data, setData] = useState<Data | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/support/ticket${t ? `?t=${encodeURIComponent(t)}` : ''}`, { cache: 'no-store' });
    if (r.ok) setData(await r.json());
    else setErr((await r.json().catch(() => ({}))).error ?? 'Could not load this chat.');
  }, [t]);
  useEffect(() => { if (user) { setData(null); load(); const i = setInterval(load, 10000); return () => clearInterval(i); } }, [user, load]);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true); setErr(null);
    const r = await fetch('/api/support/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text, ticketId: data?.ticket?.id }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error ?? 'Not sent. Try again.');
    setText(''); setData(d);
    if (d.ticket?.id && d.ticket.id !== t) router.replace(`/support?t=${d.ticket.id}`);
  };

  if (loading) return <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-primary" />;
  if (!user) return <div className="container mx-auto py-10 text-center"><p className="mb-4 text-muted-foreground">Sign in to talk to our team.</p><Button asChild><Link href="/auth/login?callbackUrl=/support">Sign in</Link></Button></div>;
  const closed = data?.ticket?.status === 'closed';

  return (
    <div className="container mx-auto max-w-2xl py-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Headset className="h-5 w-5 text-primary" /> Closebuy support
            <span className="text-sm font-normal text-muted-foreground">{data?.ticket ? `Case ${data.ticket.number}${closed ? ' · closed' : ''}` : 'New chat'}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!data && !err ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : null}
          {data && !data.messages?.length ? <p className="text-sm text-muted-foreground">Tell us what you need help with: an order, a payment, a delivery, a booking or your account. A member of our team will reply here.</p> : null}
          {data?.messages?.map((m) => (
            <div key={m.id} className={cn('flex', m.sender === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm', m.sender === 'user' ? 'bg-primary text-primary-foreground' : 'border bg-card')}>
                {m.sender !== 'user' ? <p className="mb-0.5 text-[11px] opacity-70">Closebuy support{m.sender === 'ai' ? ' · automatic' : ''}</p> : null}
                {m.body}
              </div>
            </div>
          ))}
          {closed ? (
            <div className="space-y-2 pt-2 text-center">
              <p className="text-sm text-muted-foreground">This chat is closed.</p>
              <Button asChild><Link href="/support">Start a new chat</Link></Button>
            </div>
          ) : data ? (
            <div className="flex items-end gap-2 pt-2">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write to our team" maxLength={1500} rows={2} className="flex-1" />
              <Button onClick={send} disabled={busy || !text.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button>
            </div>
          ) : null}
          {err ? <p className="text-sm text-destructive">{err}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
