'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Headset, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

type Line = { id: string; sender: 'user' | 'admin' | 'ai'; body: string; createdAt: string };
type Data = { ticket: { id: string; number: string; status: 'open' | 'closed' } | null; messages?: Line[] };

/** Talk to Closebuy's team (the website side of the app's Help & support chat). */
export default function SupportPage() {
  const { user, loading } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetch('/api/support/ticket', { cache: 'no-store' });
    if (r.ok) setData(await r.json());
  }, []);
  useEffect(() => { if (user) { load(); const t = setInterval(load, 10000); return () => clearInterval(t); } }, [user, load]);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true); setErr(null);
    const r = await fetch('/api/support/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error ?? 'Not sent. Try again.');
    setText(''); setData(d);
  };

  if (loading) return <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-primary" />;
  if (!user) return <div className="container mx-auto py-10 text-center"><p className="mb-4 text-muted-foreground">Sign in to talk to our team.</p><Button asChild><Link href="/auth/login">Sign in</Link></Button></div>;

  return (
    <div className="container mx-auto max-w-2xl py-8">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Headset className="h-5 w-5 text-primary" /> Help &amp; support {data?.ticket ? <span className="text-sm font-normal text-muted-foreground">{data.ticket.number}{data.ticket.status === 'closed' ? ' · closed' : ''}</span> : null}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {!data ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : null}
          {data && !data.messages?.length ? <p className="text-sm text-muted-foreground">Write to Closebuy&apos;s team and we&apos;ll reply here and send you a notification.</p> : null}
          {data?.messages?.map((m) => (
            <div key={m.id} className={cn('flex', m.sender === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm', m.sender === 'user' ? 'bg-primary text-primary-foreground' : 'border bg-card')}>
                {m.sender === 'admin' ? <p className="mb-0.5 text-[11px] opacity-70">Closebuy support</p> : null}
                {m.body}
              </div>
            </div>
          ))}
          <div className="flex items-end gap-2 pt-2">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write to our team" maxLength={1500} rows={2} className="flex-1" />
            <Button onClick={send} disabled={busy || !text.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button>
          </div>
          {err ? <p className="text-sm text-destructive">{err}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
