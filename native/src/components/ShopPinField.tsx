import * as Location from 'expo-location';
import { Check, Crosshair, MapPin, Search } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Button, Row, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';

export type Pin = { lat: number; lng: number };

/** Same bounds the server checks: a pin outside Nigeria is almost certainly a mistake. */
const inNigeria = (p: Pin) => p.lat >= 4 && p.lat <= 14 && p.lng >= 2.5 && p.lng <= 15;
const round = (p: Pin): Pin => ({ lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 });

/** A Leaflet map (OpenStreetMap, no API key) in a WebView: tap the map or drag the pin; moves are posted back. */
const MAP_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{margin:0;height:100%;background:#e8eae6}.leaflet-tooltip.lbl{white-space:normal;width:max-content;max-width:200px;font:600 12px/1.3 sans-serif;text-align:center}.p{width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#E8603C;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.3)}</style>
</head><body><div id="m"></div><script>
var map=L.map('m',{zoomControl:true}).setView([6.5244,3.3792],12),pin=null;
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap',maxZoom:19}).addTo(map);
var icon=L.divIcon({className:'',html:'<div class="p"></div>',iconSize:[30,30],iconAnchor:[15,30]});
function send(ll){window.ReactNativeWebView.postMessage(JSON.stringify({lat:ll.lat,lng:ll.lng}));}
window.setPin=function(lat,lng,zoom){if(!pin){pin=L.marker([lat,lng],{icon:icon,draggable:true}).addTo(map);pin.on('dragend',function(){send(pin.getLatLng());});}else{pin.setLatLng([lat,lng]);}
 if(zoom){map.flyTo([lat,lng],18,{duration:0.8});}else if(!map.getBounds().pad(-0.2).contains([lat,lng])){map.setView([lat,lng],Math.max(map.getZoom(),16));}};
window.setLabel=function(t){if(!pin)return;pin.unbindTooltip();if(t){pin.bindTooltip(t,{permanent:true,direction:'top',offset:[0,-30],className:'lbl'}).openTooltip();}};
map.on('click',function(e){send(e.latlng);});
</script></body></html>`;

type Place = { address: string; street?: string; area?: string; city?: string; state?: string };

/** The place under the pin as a shop street address + city (same rules as the website). */
function shopAddressFromPlace(p: Place): { streetAddress: string; city: string } | null {
  const city = p.city || p.state || '';
  const streetAddress = [p.street, p.area !== city ? p.area : undefined].filter(Boolean).join(', ');
  if (!p.street && !streetAddress) {
    const rest = p.address.split(',').map((x) => x.trim()).filter((x) => x && x !== city && x !== p.state && !/^\d{5,6}$/.test(x));
    return rest.length < 2 ? null : { streetAddress: rest.join(', '), city };
  }
  return streetAddress ? { streetAddress, city } : null;
}
const norm = (x: string) => x.toLowerCase().replace(/\bstreet\b/g, 'st').replace(/\broad\b/g, 'rd').replace(/\bavenue\b/g, 'ave').replace(/[^a-z0-9]/g, '');

/** Enough of an address to be worth looking up. */
const lookupable = (a: string) => a.replace(/[^a-z]/gi, '').length >= 8 && /[a-z]{3,}/i.test(a);

/**
 * "Shop pin" on the app's store details: buyers near the shop see it first and delivery is priced from it.
 * Placed from the street address as it's typed (and the map zooms in on it); the owner can drag it, tap
 * the map or use this phone's location, and once they have, address changes no longer move it.
 */
export function ShopPinField({
  value,
  onChange,
  address,
  onUseAddress,
}: {
  value: Pin | null;
  onChange: (p: Pin) => void;
  address: string;
  /** Offered as "Use as shop address": fills the form's street address and city from the pin. */
  onUseAddress?: (a: { streetAddress: string; city: string }) => void;
}) {
  const c = useColors('shop');
  const web = useRef<WebView>(null);
  const [busy, setBusy] = useState<'gps' | 'address' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  // Who placed the pin. One that was already saved counts as the owner's.
  const [source, setSource] = useState<'auto' | 'manual' | null>(value ? 'manual' : null);
  const zoomNext = useRef(true); // the first time a pin shows, zoom in on it
  const lookup = useRef(0);
  // What the map says is at the pin: shown on the pin and under the map.
  const [place, setPlace] = useState<Place | null>(null);
  const [placeBusy, setPlaceBusy] = useState(false);
  useEffect(() => {
    if (!value) return setPlace(null);
    let live = true;
    setPlaceBusy(true);
    const t = setTimeout(async () => {
      const d = await api<Place>(`/api/geocode/reverse?lat=${value.lat}&lon=${value.lng}`).catch(() => null);
      if (!live) return;
      setPlace(d && typeof d.address === 'string' ? d : null);
      setPlaceBusy(false);
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [value?.lat, value?.lng]);
  useEffect(() => {
    if (ready) web.current?.injectJavaScript(`window.setLabel && window.setLabel(${JSON.stringify(place?.address ?? '')}); true;`);
  }, [ready, place, value?.lat, value?.lng]);
  const fromPin = place ? shopAddressFromPlace(place) : null;
  const pinMatchesForm = !!fromPin && !!address && norm([fromPin.streetAddress, fromPin.city].filter(Boolean).join(', ')) === norm(address);
  const useAddress = () => {
    if (!fromPin || !onUseAddress) return;
    setSource('manual'); // the pin is where the shop is; don't move it to wherever the new text geocodes
    lookup.current++;
    onUseAddress(fromPin);
  };

  useEffect(() => {
    if (!ready || !value) return;
    const zoom = zoomNext.current;
    zoomNext.current = false;
    web.current?.injectJavaScript(`window.setPin && window.setPin(${value.lat}, ${value.lng}, ${zoom}); true;`);
  }, [ready, value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Pin, from: 'auto' | 'manual' = 'manual', zoom = false) => {
    if (!inNigeria(p)) return setNote('That spot is outside Nigeria. Move the pin to where your shop is.');
    setNote(null);
    setSource(from);
    if (zoom) zoomNext.current = true;
    onChange(round(p));
  };

  // Follow the address automatically until the owner places the pin themselves.
  useEffect(() => {
    if (source === 'manual' || !lookupable(address)) return;
    const id = ++lookup.current;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ latitude: number; longitude: number }>(`/api/geocode/forward?address=${encodeURIComponent(address)}`);
        if (id === lookup.current) set({ lat: r.latitude, lng: r.longitude }, 'auto', true);
      } catch {
        /* no match yet: leave the pin as it is */
      }
    }, 900);
    return () => clearTimeout(t);
  }, [address, source]); // eslint-disable-line react-hooks/exhaustive-deps

  const useHere = async () => {
    setBusy('gps');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setNote('Location is off for Closebuy. Find your address or tap the map instead.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      set({ lat: pos.coords.latitude, lng: pos.coords.longitude }, 'manual', true);
    } catch {
      setNote("We couldn't get your location. Find your address or tap the map instead.");
    } finally {
      setBusy(null);
    }
  };

  const findAddress = async () => {
    if (!address.trim()) return setNote('Fill in your address and city first.');
    setBusy('address');
    lookup.current++; // cancel any automatic lookup in flight
    try {
      const r = await api<{ latitude: number; longitude: number }>(`/api/geocode/forward?address=${encodeURIComponent(address)}`);
      set({ lat: r.latitude, lng: r.longitude }, 'auto', true);
    } catch {
      setNote("We couldn't find that address on the map. Tap the map where your shop is instead.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ marginBottom: 16 }}>
      <Row gap={6}><MapPin color={c.primary} size={16} /><Txt side="shop" size={13} weight="600">Shop pin</Txt></Row>
      <Txt side="shop" size={12} muted style={{ marginTop: 2, marginBottom: 8 }}>Buyers near you see you first, delivery is priced from here, and pickup customers get directions to this spot.</Txt>
      <Row gap={8} style={{ marginBottom: 8 }}>
        <Button side="shop" small kind="secondary" title="I'm at my shop now" icon={<Crosshair color={c.text} size={14} />} onPress={useHere} loading={busy === 'gps'} disabled={!!busy} style={{ flex: 1 }} />
        <Button side="shop" small kind="secondary" title="Move to my address" icon={<Search color={c.text} size={14} />} onPress={findAddress} loading={busy === 'address'} disabled={!!busy} style={{ flex: 1 }} />
      </Row>
      <View style={{ height: 220, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
        <WebView
          ref={web as never}
          source={{ html: MAP_HTML }}
          originWhitelist={['*']}
          javaScriptEnabled
          nestedScrollEnabled
          onLoadEnd={(): void => setReady(true)}
          onMessage={(e) => {
            try {
              const p = JSON.parse(e.nativeEvent.data) as Pin;
              if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) set(p);
            } catch {
              /* not a pin */
            }
          }}
        />
      </View>
      {value && (place || placeBusy) ? (
        <View style={{ marginTop: 8, padding: 10, borderRadius: radius.sm, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, gap: 8 }}>
          <Row gap={6} style={{ alignItems: 'flex-start' }}>
            <MapPin color={c.primary} size={14} style={{ marginTop: 2 }} />
            <Txt side="shop" size={13} style={{ flex: 1 }} muted={!place}>
              {place ? `Pin is at ${place.address}` : 'Finding the address at the pin…'}
            </Txt>
          </Row>
          {onUseAddress && fromPin ? (
            pinMatchesForm ? (
              <Row gap={4}><Check color={c.muted} size={13} /><Txt side="shop" size={12} muted>This is your shop address</Txt></Row>
            ) : (
              <Button side="shop" small kind="secondary" title="Use as shop address" onPress={useAddress} />
            )
          ) : null}
        </View>
      ) : null}
      <Txt side="shop" size={12} color={note ? c.danger : c.muted} style={{ marginTop: 6 }}>
        {note ??
          (!value
            ? 'Your pin is placed from your street address. You can also tap the map where your shop is.'
            : source === 'auto'
              ? 'Pin placed from your address. Check it sits on your shop, and drag it if not.'
              : 'Pin set. Drag it or tap the map to fine-tune.')}
      </Txt>
    </View>
  );
}
