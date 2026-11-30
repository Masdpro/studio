'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type Pin = { lat: number; lng: number };

const LAGOS: Pin = { lat: 6.5244, lng: 3.3792 };

const icon = L.divIcon({
  className: '',
  html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#E8603C;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.3)"></div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

/**
 * The map inside the shop pin picker: tap anywhere or drag the pin to move it.
 * OpenStreetMap tiles, no API key. Kept separate so it only loads in the browser.
 */
export function ShopPinMap({ pin, onChange }: { pin: Pin | null; onChange: (p: Pin) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    if (!box.current || map.current) return;
    const start = pin ?? LAGOS;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([start.lat, start.lng], pin ? 17 : 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 19 }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => change.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      marker.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the pin on the map in step with the chosen position.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      marker.current = L.marker([pin.lat, pin.lng], { icon, draggable: true, title: 'Your shop' }).addTo(m);
      marker.current.on('dragend', () => {
        const p = marker.current!.getLatLng();
        change.current({ lat: p.lat, lng: p.lng });
      });
    } else {
      marker.current.setLatLng([pin.lat, pin.lng]);
    }
    if (!m.getBounds().pad(-0.2).contains([pin.lat, pin.lng])) m.setView([pin.lat, pin.lng], Math.max(m.getZoom(), 16));
  }, [pin?.lat, pin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} className="h-full w-full" role="application" aria-label="Map: tap where your shop is, or drag the pin" />;
}
