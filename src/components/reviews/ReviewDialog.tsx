'use client';

import { useEffect, useState } from 'react';
import { Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Order } from '@/lib/types';
import { LeaveReviewForm } from './LeaveReviewForm';

type Existing = { vendor: { rating: 'positive' | 'negative' } | null; hasRider: boolean };

/** "Leave a review" on a completed order; shows the customer's rating once it has been sent. */
export function ReviewDialog({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  const [existing, setExisting] = useState<Existing | null>(null);
  useEffect(() => {
    fetch(`/api/orders/${order.id}/review`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setExisting(d))
      .catch(() => {});
  }, [order.id]);

  if (existing?.vendor) {
    const Icon = existing.vendor.rating === 'positive' ? ThumbsUp : ThumbsDown;
    return (
      <span className="inline-flex items-center gap-1.5 px-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4" /> Reviewed
      </span>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="border-yellow-500 text-yellow-700 hover:bg-yellow-50">
          <Star className="mr-2 h-4 w-4" /> Leave a review
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Star className="h-5 w-5 text-primary" /> Review your order</DialogTitle>
          <DialogDescription>Your thumbs up or down helps other shoppers choose{order.deliveryAgentId ? ', and helps good riders get more jobs' : ''}.</DialogDescription>
        </DialogHeader>
        <LeaveReviewForm
          orderId={order.id}
          hasRider={existing?.hasRider ?? !!order.deliveryAgentId}
          onReviewSubmit={() => {
            setExisting((e) => ({ hasRider: e?.hasRider ?? false, vendor: { rating: 'positive' } }));
            setOpen(false);
            fetch(`/api/orders/${order.id}/review`).then((r) => (r.ok ? r.json() : null)).then((d) => d && setExisting(d)).catch(() => {});
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
