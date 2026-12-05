'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Check, Crosshair, Loader2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inNigeria, sameAddress, shopAddressFromPlace, type PinPlace } from '@/lib/shop-pin';
import type { Pin } from './ShopPinMap';

const ShopPinMap = dynamic(() => import('./ShopPinMap').then((m) => m.ShopPinMap), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-muted/40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>,
});

export type { Pin };

/** Enough of an address to be worth looking up: a street and something after it. */
const lookupable = (a?: string) => !!a && a.replace(/[^a-z]/gi, '').length >= 8 && /[a-z]{3,}/i.test(a);

/**
 * "Where is your shop?" The pin is placed from the street address as it is typed, and the map zooms
 * in on it. The owner can then drag it, tap the map, or use this device's location (best when standing
 * in the shop); once they've placed it themselves, address changes no longer move it.
 * Buyers see how far away the shop is, pickup customers get directions to it, and delivery is priced from it.
 */
export function ShopPinPicker({
  value,
  onChange,
  address,
  error,
  onUseAddress,
}: {
  value: Pin | null;
  onChange: (p: Pin | null) => void;
  address?: string;
  error?: string;
  /** Offered as "Use as shop address": fills the form's street address and city from the pin. */
  onUseAddress?: (a: { streetAddress: string; city: string }) => void;
}) {
  const [busy, setBusy] = useState<'gps' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Who placed the current pin. A pin that was already saved counts as the owner's.
  const [source, setSource] = useState<'auto' | 'manual' | null>(value ? 'manual' : null);
  // Bumped whenever the map should jump to the pin (placed from the address or this device).
  const [focus, setFocus] = useState(0);
  const lookup = useRef(0);
  // What the map says is at the pin, shown on the pin and under the map.
  const [place, setPlace] = useState<PinPlace | null>(null);
  const [placeBusy, setPlaceBusy] = useState(false);

  useEffect(() => {
    if (!value) return setPlace(null);
    let live = true;
    setPlaceBusy(true);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/geocode/reverse?lat=${value.lat}&lon=${value.lng}`).catch(() => null);
      const d = res?.ok ? await res.json().catch(() => null) : null;
      if (!live) return;
      setPlace(d && typeof d.address === 'string' ? d : null);
      setPlaceBusy(false);
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const fromPin = place ? shopAddressFromPlace(place) : null;
  const pinMatchesForm = !!fromPin && !!address && sameAddress([fromPin.streetAddress, fromPin.city].filter(Boolean).join(', '), address);
  const useAddress = () => {
    if (!fromPin || !onUseAddress) return;
    setSource('manual'); // the pin is where the shop is; don't move it to wherever the new text geocodes
    lookup.current++;
    onUseAddress(fromPin);
  };

  const set = (p: Pin, from: 'auto' | 'manual' = 'manual', zoom = false) => {
    if (!inNigeria(p.lat, p.lng)) {
      setNote('That spot is outside Nigeria. Move the pin to where your shop is.');
      return false;
    }
    setNote(null);
    setSource(from);
    onChange({ lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 });
    if (zoom) setFocus((n) => n + 1);
    return true;
  };

  const geocode = async (a: string): Promise<Pin | null> => {
    const res = await fetch(`/api/geocode/forward?address=${encodeURIComponent(a)}`);
    const d = await res.json().catch(() => ({}));
    return res.ok && typeof d.latitude === 'number' ? { lat: d.latitude, lng: d.longitude } : null;
  };

  // Follow the address automatically until the owner places the pin themselves.
  useEffect(() => {
    if (source === 'manual' || !lookupable(address)) return;
    const id = ++lookup.current;
    const t = setTimeout(async () => {
      const p = await geocode(address!).catch(() => null);
      if (id !== lookup.current || !p) return; // a newer address was typed, or no match: leave the pin as it is
      set(p, 'auto', true);
    }, 900);
    return () => clearTimeout(t);
  }, [address, source]); // eslint-disable-line react-hooks/exhaustive-deps

  const useHere = () => {
    if (!navigator.geolocation) {
      setNote("This browser can't share its location. Drag the pin or tap the map instead.");
      return;
    }
    setBusy('gps');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(null);
        set({ lat: pos.coords.latitude, lng: pos.coords.longitude }, 'manual', true);
      },
      () => {
        setBusy(null);
        setNote('Location is off for this site. Drag the pin or tap the map instead.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  // Short label for on the map itself (the full address is in the card below it).
  const shortLabel = place ? place.street || place.address.split(',').slice(0, 2).join(',') : undefined;

  return (
    <div id="shop-pin" className="scroll-mt-24 space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium"><MapPin className="h-4 w-4 text-primary" /> Shop pin</p>
        <p className="text-xs text-muted-foreground">Placed from your street address. Drag it or tap the map to put it exactly on your shop.</p>
      </div>
      <div className="relative h-64 overflow-hidden rounded-xl border sm:h-72">
        <ShopPinMap pin={value} onChange={(p) => set(p)} focus={focus} label={shortLabel} />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={useHere}
          disabled={!!busy}
          className="absolute right-3 top-3 z-[500] h-9 rounded-full bg-background/95 px-3 shadow-md hover:bg-background"
        >
          {busy === 'gps' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Crosshair className="mr-1.5 h-4 w-4" />} I&apos;m at my shop
        </Button>
      </div>
      {value && (place || placeBusy) ? (
        <div className="space-y-3 rounded-xl border bg-card p-3" aria-live="polite">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Your pin is at</p>
              {placeBusy && !place ? (
                <p className="text-sm text-muted-foreground">Finding the address…</p>
              ) : (
                <p className="break-words text-sm font-medium leading-snug">{place?.address}</p>
              )}
            </div>
          </div>
          {onUseAddress && fromPin ? (
            pinMatchesForm ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5" /> This is your shop address</p>
            ) : (
              <Button type="button" size="sm" onClick={useAddress} className="w-full sm:w-auto">Use as shop address</Button>
            )
          ) : null}
        </div>
      ) : null}
      <p className={`text-xs ${error || note ? 'text-destructive' : 'text-muted-foreground'}`}>
        {error ??
          note ??
          (!value
            ? 'Type your street address above and the pin will drop on it, or tap the map where your shop is.'
            : source === 'auto'
              ? 'Check the pin sits on your shop, and drag it if not.'
              : null)}
      </p>
    </div>
  );
}
