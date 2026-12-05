'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Check, Crosshair, Loader2, MapPin, Search } from 'lucide-react';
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
  const [busy, setBusy] = useState<'gps' | 'address' | null>(null);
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
      setNote("This browser can't share its location. Find your address or tap the map instead.");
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
    lookup.current++; // cancel any automatic lookup in flight
    try {
      const p = await geocode(address);
      // Asked for on purpose, so later address edits follow it again.
      if (p) set(p, 'auto', true);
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
          {busy === 'address' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Search className="mr-1.5 h-4 w-4" />} Move pin to my address
        </Button>
      </div>
      <div className="h-64 overflow-hidden rounded-lg border">
        <ShopPinMap pin={value} onChange={(p) => set(p)} focus={focus} label={place?.address} />
      </div>
      {value && (place || placeBusy) ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm" aria-live="polite">
          <MapPin className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            {placeBusy && !place ? <span className="text-muted-foreground">Finding the address at the pin…</span> : <>Pin is at <span className="font-medium">{place?.address}</span></>}
          </span>
          {onUseAddress && fromPin ? (
            pinMatchesForm ? (
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5" /> Shop address</span>
            ) : (
              <Button type="button" size="sm" variant="secondary" onClick={useAddress}>Use as shop address</Button>
            )
          ) : null}
        </div>
      ) : null}
      <p className={`text-xs ${error || note ? 'text-destructive' : 'text-muted-foreground'}`}>
        {error ??
          note ??
          (!value
            ? 'Your pin is placed from your street address. You can also tap the map where your shop is.'
            : source === 'auto'
              ? 'Pin placed from your address. Check it sits on your shop, and drag it if not.'
              : 'Pin set. Drag it or tap the map to fine-tune.')}
      </p>
    </div>
  );
}
