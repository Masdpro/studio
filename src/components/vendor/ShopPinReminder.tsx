'use client';

import { MapPin } from 'lucide-react';

/**
 * Shown to vendors who haven't dropped their shop pin yet. Without it, buyers can't see how near
 * the shop is and it can't appear in "Near you"; delivery is charged at the standard rate.
 */
export function ShopPinReminder({ onOpen }: { onOpen?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4">
      <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Drop your shop pin</p>
        <p className="text-sm text-muted-foreground">Buyers near you see you first. Add your pin in your shop profile so shoppers see how close you are.</p>
      </div>
      {onOpen && (
        <button type="button" onClick={onOpen} className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground">
          Add pin
        </button>
      )}
    </div>
  );
}
