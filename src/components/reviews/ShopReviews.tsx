'use client';

import { useEffect, useState } from 'react';
import { MessageSquare, ThumbsDown, ThumbsUp } from 'lucide-react';

export type ReviewSummary = { positive: number; total: number; percent: number | null };
type Review = { id: string; rating: 'positive' | 'negative'; comment: string | null; createdAt: string; by: string };

/** "92% thumbs up (25 reviews)" — nothing until a shop has its first review. */
export function ReviewScore({ summary, className }: { summary?: ReviewSummary | null; className?: string }) {
  if (!summary?.total) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${className ?? ''}`} title={`${summary.positive} of ${summary.total} customers gave a thumbs up`}>
      <ThumbsUp className="h-4 w-4 text-green-600" /> {summary.percent}% · {summary.total} review{summary.total === 1 ? '' : 's'}
    </span>
  );
}

/** A shop's score and its latest reviews with comments (the store page and the vendor's own Reviews tab). */
export function ShopReviews({ vendorId, title = 'What customers say', emptyText = 'No reviews yet. Customers can review an order once they receive it.', limit = 20 }: { vendorId: string; title?: string; emptyText?: string; limit?: number }) {
  const [data, setData] = useState<{ summary: ReviewSummary; reviews: Review[] } | null>(null);
  useEffect(() => {
    fetch(`/api/vendors/${vendorId}/reviews?limit=${limit}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => {});
  }, [vendorId, limit]);
  if (!data) return null;
  const withWords = data.reviews.filter((r) => r.comment);
  return (
    <section aria-label="Reviews" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><MessageSquare className="h-5 w-5 text-primary" />{title}</h2>
        <ReviewScore summary={data.summary} className="text-sm text-muted-foreground" />
      </div>
      {!data.summary.total ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : !withWords.length ? (
        <p className="text-sm text-muted-foreground">{data.summary.positive} thumbs up and {data.summary.total - data.summary.positive} thumbs down so far, no comments yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {withWords.map((r) => (
            <li key={r.id} className="rounded-lg border p-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                {r.rating === 'positive' ? <ThumbsUp className="h-4 w-4 text-green-600" /> : <ThumbsDown className="h-4 w-4 text-red-600" />}
                {r.by}
                <span className="font-normal text-muted-foreground">· {new Date(r.createdAt).toLocaleDateString()}</span>
              </p>
              <p className="mt-1 text-sm">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
