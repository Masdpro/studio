'use client';

import { useEffect, useState } from 'react';
import { Loader2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type Rating = 'positive' | 'negative';
type State = { canReview: boolean; review: { rating: Rating; comment: string | null } | null };

/** On a finished booking: thumbs up or down for the professional, with an optional comment. Saved once. */
export function BookingReview({ bookingId, providerName }: { bookingId: string; providerName: string }) {
  const { toast } = useToast();
  const [state, setState] = useState<State | null>(null);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<Rating | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/bookings/${bookingId}/review`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setState)
      .catch(() => {});
  }, [bookingId]);

  if (!state?.canReview) return null;
  if (state.review) {
    const Icon = state.review.rating === 'positive' ? ThumbsUp : ThumbsDown;
    return (
      <div className="rounded-md bg-muted/50 p-3 text-sm">
        <p className="flex items-center gap-1.5 font-medium">
          <Icon className={cn('h-4 w-4', state.review.rating === 'positive' ? 'text-green-600' : 'text-red-600')} /> Your review
        </p>
        {state.review.comment && <p className="mt-1 text-muted-foreground">{state.review.comment}</p>}
      </div>
    );
  }
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}><ThumbsUp className="mr-1.5 h-3.5 w-3.5" />Review {providerName}</Button>;

  const send = async () => {
    if (!rating) return setError('Choose a thumbs up or down.');
    setError(null);
    setSaving(true);
    const res = await fetch(`/api/bookings/${bookingId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating, comment: note }),
    });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(d.error ?? 'Could not save your review.');
    setState(d);
    toast({ title: 'Thanks for your review', description: 'It helps other customers choose.' });
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-sm font-semibold">How was {providerName}?</p>
      <div className="flex gap-2" role="radiogroup" aria-label={`Rate ${providerName}`}>
        {(['positive', 'negative'] as const).map((r) => {
          const on = rating === r;
          const Icon = r === 'positive' ? ThumbsUp : ThumbsDown;
          return (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setRating(r)}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-lg border p-2.5 text-sm font-medium transition-colors',
                on ? (r === 'positive' ? 'border-green-600 bg-green-500/10 text-green-600' : 'border-red-500 bg-red-500/10 text-red-600') : 'hover:bg-muted',
              )}
            >
              <Icon className="h-4 w-4" /> {r === 'positive' ? 'Good' : 'Not good'}
            </button>
          );
        })}
      </div>
      <Textarea placeholder="What went well or could be better? (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={send} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send review</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Not now</Button>
      </div>
      <p className="text-xs text-muted-foreground">Reviews can’t be changed once sent. Others see your first name with your comment.</p>
    </div>
  );
}
