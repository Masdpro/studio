'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Crosshair, Loader2, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inNigeria } from '@/lib/shop-pin';
import type { Pin } from './ShopPinMap';

const ShopPinMap = dynamic(() => import('./ShopPinMap').then((m) => m.ShopPinMap), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-muted/40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>,
});

export type { Pin };

/**
 * "Where is your shop?" Drop a pin by using this device's location (best when standing in the shop),
 * finding the street address, or tapping the map. Buyers see how far away the shop is (pickup customers get
 * directions to it from the shop page) and delivery is priced from it.
 */
export function ShopPinPicker({ value, onChange, address, error }: { value: Pin | null; onChange: (p: Pin | null) => void; address?: string; error?: string }) {
  const [busy, setBusy] = useState<'gps' | 'address' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const set = (p: Pin) => {
    if (!inNigeria(p.lat, p.lng)) {
      setNote('That spot is outside Nigeria. Move the pin to where your shop is.');
      return;
    }
    setNote(null);
    onChange({ lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 });
  };

  const useHere = () => {
    if (!navigator.geolocation) {
      setNote("This browser can't share its location. Find your address or tap the map instead.");
      return;
    }
    setBusy('gps');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(null);
        set({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setBusy(null);
        setNote('Location is off for this site. Find your address or tap the map instead.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const findAddress = async () => {
    if (!address?.trim()) {
      setNote('Fill in your street address and city first.');
      return;
    }
    setBusy('address');
    try {
      const res = await fetch(`/api/geocode/forward?address=${encodeURIComponent(address)}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok && typeof d.latitude === 'number') set({ lat: d.latitude, lng: d.longitude });
      else setNote("We couldn't find that address on the map. Tap the map where your shop is instead.");
    } catch {
      setNote("We couldn't reach the map. Try again, or tap the map.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div id="shop-pin" className="scroll-mt-24 space-y-2">
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium"><MapPin className="h-4 w-4 text-primary" /> Shop pin</p>
        <p className="text-xs text-muted-foreground">Buyers near you see you first, delivery is priced from here, and pickup customers get directions to this spot.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={useHere} disabled={!!busy}>
          {busy === 'gps' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Crosshair className="mr-1.5 h-4 w-4" />} I&apos;m at my shop now
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={findAddress} disabled={!!busy}>
          {busy === 'address' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Search className="mr-1.5 h-4 w-4" />} Find my address
        </Button>
      </div>
      <div className="h-64 overflow-hidden rounded-lg border">
        <ShopPinMap pin={value} onChange={set} />
      </div>
      <p className={`text-xs ${error || note ? 'text-destructive' : 'text-muted-foreground'}`}>
        {error ?? note ?? (value ? 'Pin set. Drag it or tap the map to fine-tune.' : 'No pin yet: tap the map where your shop is.')}
      </p>
    </div>
  );
}
