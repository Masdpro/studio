'use client';

import Link from 'next/link';
import { MapPin, Navigation, Store } from 'lucide-react';
import { SafeImage } from '@/components/ui/safe-image';
import { DealsScroller } from '@/components/home/DealsScroller';
import { NEAR_KM, deliveryFeeFrom, formatDistance } from '@/lib/shop-distance';
import type { Vendor } from '@/lib/types';

/** "Near you": the closest shops, nearest first, with how far each is and what delivery costs. */
export function NearYouRow({ shops }: { shops: { vendor: Vendor; km: number }[] }) {
  if (!shops.length) return null;
  return (
    <section aria-labelledby="near-you">
      <h2 id="near-you" className="mb-4 flex items-center gap-2 text-xl font-bold sm:text-2xl">
        <Navigation className="h-6 w-6 text-primary" />
        Near you
      </h2>
      <DealsScroller>
        {shops.map(({ vendor, km }) => (
          <Link
            key={vendor.id}
            href={`/vendor/${vendor.id}`}
            className="group flex w-60 shrink-0 snap-start items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm transition-colors hover:border-primary"
          >
            <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
              {vendor.imageUrl ? (
                <SafeImage src={vendor.imageUrl} alt="" fill sizes="56px" className="object-cover" />
              ) : (
                <Store className="h-6 w-6 text-muted-foreground" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold group-hover:underline">{vendor.businessName}</span>
              <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3 w-3 shrink-0 text-primary" />
                {formatDistance(km)} away
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs">
                <span className="whitespace-nowrap font-medium">₦{deliveryFeeFrom(km).toLocaleString()} delivery</span>
                {km <= NEAR_KM && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">Local</span>}
              </span>
            </span>
          </Link>
        ))}
      </DealsScroller>
    </section>
  );
}
