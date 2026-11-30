import * as Location from 'expo-location';
import { Crosshair, MapPin, Search } from 'lucide-react-native';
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
<style>html,body,#m{margin:0;height:100%;background:#e8eae6}.p{width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#E8603C;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.3)}</style>
</head><body><div id="m"></div><script>
var map=L.map('m',{zoomControl:true}).setView([6.5244,3.3792],12),pin=null;
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap',maxZoom:19}).addTo(map);
var icon=L.divIcon({className:'',html:'<div class="p"></div>',iconSize:[30,30],iconAnchor:[15,30]});
function send(ll){window.ReactNativeWebView.postMessage(JSON.stringify({lat:ll.lat,lng:ll.lng}));}
window.setPin=function(lat,lng){if(!pin){pin=L.marker([lat,lng],{icon:icon,draggable:true}).addTo(map);pin.on('dragend',function(){send(pin.getLatLng());});}else{pin.setLatLng([lat,lng]);}
 if(!map.getBounds().pad(-0.2).contains([lat,lng])){map.setView([lat,lng],Math.max(map.getZoom(),16));}};
map.on('click',function(e){send(e.latlng);});
</script></body></html>`;

/**
 * "Shop pin" on the app's store details: buyers near the shop see it first and delivery is priced from it.
 * Set it from this phone's location (best when standing in the shop), the street address, or the map.
 */
export function ShopPinField({ value, onChange, address }: { value: Pin | null; onChange: (p: Pin) => void; address: string }) {
  const c = useColors('shop');
  const web = useRef<WebView>(null);
  const [busy, setBusy] = useState<'gps' | 'address' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const show = (p: Pin | null) => {
    if (p) web.current?.injectJavaScript(`window.setPin && window.setPin(${p.lat}, ${p.lng}); true;`);
  };
  useEffect(() => {
    if (ready) show(value);
  }, [ready, value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Pin) => {
    if (!inNigeria(p)) return setNote('That spot is outside Nigeria. Move the pin to where your shop is.');
    setNote(null);
    onChange(round(p));
  };

  const useHere = async () => {
    setBusy('gps');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setNote('Location is off for Closebuy. Find your address or tap the map instead.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      set({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      setNote("We couldn't get your location. Find your address or tap the map instead.");
    } finally {
      setBusy(null);
    }
  };

  const findAddress = async () => {
    if (!address.trim()) return setNote('Fill in your address and city first.');
    setBusy('address');
    try {
      const r = await api<{ latitude: number; longitude: number }>(`/api/geocode/forward?address=${encodeURIComponent(address)}`);
      set({ lat: r.latitude, lng: r.longitude });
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
        <Button side="shop" small kind="secondary" title="Find my address" icon={<Search color={c.text} size={14} />} onPress={findAddress} loading={busy === 'address'} disabled={!!busy} style={{ flex: 1 }} />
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
      <Txt side="shop" size={12} color={note ? c.danger : c.muted} style={{ marginTop: 6 }}>
        {note ?? (value ? 'Pin set. Drag it or tap the map to fine-tune.' : 'No pin yet: tap the map where your shop is.')}
      </Txt>
    </View>
  );
}
