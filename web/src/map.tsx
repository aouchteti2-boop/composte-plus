import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { Button } from './ui';

export type Pin = { id: string; lat: number; lng: number; kind: 'centre' | 'wait' | 'plan' | 'now' | 'here'; n?: number; title: string; lines?: string[]; to?: string };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const HOUSE = '<path d="M12 8V21M12 8a4 4 0 0 0-4-4H6a4 4 0 0 0 4 4h2Zm0 3a4 4 0 0 1 4-4h2a4 4 0 0 1-4 4h-2Z"/>', TRUCK = '<path d="M14 17V6H3v11h2m4 0h5m0-7h4l3 3.500V17h-2"/><circle cx="7" cy="17.500" r="2"/><circle cx="17" cy="17.500" r="2"/>';
const icon = (p: Pin) => L.divIcon({ className: '', iconSize: [38, 46], iconAnchor: [19, 45], popupAnchor: [0, -40], html: `<span class="pin ${p.kind}"><i>${p.n ?? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round">${p.kind === 'centre' ? HOUSE : TRUCK}</svg>`}</i></span>` });
const TUNIS: L.LatLngTuple = [36.8, 10.2];

export function MapView({ pins, route, onPick, open, height = 560 }: { pins: Pin[]; route?: [number, number][]; onPick?: (lat: number, lng: number) => void; open?: (to: string) => void; height?: number | string }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map>(undefined); const layer = useRef<L.LayerGroup>(undefined); const pick = useRef(onPick); pick.current = onPick; const go = useRef(open); go.current = open; const first = useRef(true);
  useEffect(() => {
    const m = L.map(el.current!, { scrollWheelZoom: false, zoomControl: true }).setView(TUNIS, 10); map.current = m; m.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(m); layer.current = L.layerGroup().addTo(m);
    m.on('click', (e) => { m.scrollWheelZoom.enable(); pick.current?.(+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)); });
    el.current!.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-to]'); if (a) { e.preventDefault(); go.current?.(a.dataset.to!); } });
    const o = new ResizeObserver(() => m.invalidateSize()); o.observe(el.current!); return () => { o.disconnect(); m.remove(); };
  }, []);
  const key = JSON.stringify([pins, route]);
  useEffect(() => {
    const g = layer.current!; g.clearLayers(); if (route && route.length > 1) L.polyline(route, { color: '#147a4c', weight: 5, opacity: .75, dashArray: '2 11', lineCap: 'round' }).addTo(g);
    for (const p of pins) { const m = L.marker([p.lat, p.lng], { icon: icon(p), title: p.title, zIndexOffset: p.kind === 'centre' ? 0 : 400 }).addTo(g); if (p.kind !== 'here') m.bindPopup(`<b>${esc(p.title)}</b>${(p.lines ?? []).map((x) => `<span>${esc(t(x))}</span>`).join('')}${p.to ? `<a href="${p.to}" data-to="${p.to}">${t('Ouvrir')}</a>` : ''}`); }
    if (pins.length && (first.current || !onPick)) { first.current = false; map.current!.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])).pad(.18), { maxZoom: pins.length === 1 ? 15 : 14 }); }
  }, [key]);
  return <div className="map" ref={el} style={{ height }} dir="ltr" role="application" aria-label="Carte" />;
}

/** Choix d'un point : un clic sur la carte, ou la position de l'appareil. */
export function MapPicker({ value, onChange }: { value: [number, number] | null; onChange: (v: [number, number]) => void }) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const here = () => { setErr(''); setBusy(true); navigator.geolocation?.getCurrentPosition((p) => { setBusy(false); onChange([+p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6)]); }, () => { setBusy(false); setErr('Position introuvable. Touchez la carte pour choisir le lieu.'); }, { enableHighAccuracy: true, timeout: 12_000 }); };
  return <><p className="hint" style={{ marginBottom: 10 }}>Touchez la carte à l'endroit voulu.</p><MapView height={360} pins={value ? [{ id: 'ici', lat: value[0], lng: value[1], kind: 'here', title: 'Lieu choisi' }] : []} onPick={(a, b) => onChange([a, b])} />
    <div style={{ marginTop: 12 }}><Button kind="plain" busy={busy} onClick={here}><Crosshair size={18} aria-hidden />Utiliser ma position</Button></div>{err && <p className="field-error">{err}</p>}</>;
}
