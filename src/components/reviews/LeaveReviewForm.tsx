'use client';

import { useState } from 'react';
import { Bike, Loader2, Store, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type Rating = 'positive' | 'negative';
const MAX = 500;

function Thumbs({ value, onChange, label }: { value: Rating | null; onChange: (r: Rating) => void; label: string }) {
  return (
    <div className="flex gap-3" role="radiogroup" aria-label={label}>
      {(['positive', 'negative'] as const).map((r) => {
        const on = value === r;
        const Icon = r === 'positive' ? ThumbsUp : ThumbsDown;
        return (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(r)}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-lg border p-3 text-sm font-medium transition-colors',
              on ? (r === 'positive' ? 'border-green-600 bg-green-50 text-green-700' : 'border-red-500 bg-red-50 text-red-700') : 'hover:bg-muted',
            )}
          >
            <Icon className="h-5 w-5" /> {r === 'positive' ? 'Good' : 'Not good'}
          </button>
        );
      })}
    </div>
  );
}

/** Thumbs up or down (and an optional comment) for the shop and, on a delivery, the rider. Saved once. */
export function LeaveReviewForm({ orderId, hasRider, onReviewSubmit }: { orderId: string; hasRider: boolean; onReviewSubmit: () => void }) {
  const { toast } = useToast();
  const [shop, setShop] = useState<Rating | null>(null);
  const [shopNote, setShopNote] = useState('');
  const [rider, setRider] = useState<Rating | null>(null);
  const [riderNote, setRiderNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return setError('Rate the shop with a thumbs up or down.');
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor: { rating: shop, comment: shopNote }, ...(hasRider && rider ? { agent: { rating: rider, comment: riderNote } } : {}) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? 'Could not save your review.');
      toast({ title: 'Thanks for your review', description: 'It helps other shoppers choose.' });
      onReviewSubmit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your review.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="space-y-3">
        <p className="flex items-center gap-2 font-semibold"><Store className="h-5 w-5 text-primary" /> How was the shop?</p>
        <Thumbs value={shop} onChange={setShop} label="Rate the shop" />
        <Textarea placeholder="What went well or could be better? (optional)" value={shopNote} maxLength={MAX} onChange={(e) => setShopNote(e.target.value)} />
      </div>
      {hasRider && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-semibold"><Bike className="h-5 w-5 text-primary" /> How was the rider? <span className="text-xs font-normal text-muted-foreground">(optional)</span></p>
          <Thumbs value={rider} onChange={setRider} label="Rate the rider" />
          {rider && <Textarea placeholder="Anything to add about the delivery? (optional)" value={riderNote} maxLength={MAX} onChange={(e) => setRiderNote(e.target.value)} />}
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send review</Button>
      <p className="text-center text-xs text-muted-foreground">Reviews can’t be changed once sent. Shoppers see your first name with your comment.</p>
    </form>
  );
}
