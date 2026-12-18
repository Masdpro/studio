'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { durationLabel, naira } from '@/lib/booking-time';
import type { CatalogGroup, CatalogService } from '@/lib/service-catalog';

type Category = { id: string; label: string; groups: CatalogGroup[] };
type Picked = { key: string; name: string; description: string; price: string; priceFrom: boolean; durationMin: number; location: CatalogService['location'] };

const DURATIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];
const PLACES = { shop: 'My place', home: 'Customer’s place', either: 'Either' } as const;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Quick add for service businesses: tick services from your category's common list (or type your own), check
 * the suggested price and time for each, and add them all at once.
 */
export function QuickAddServices({ open, onOpenChange, existing, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; existing: string[]; onAdded: () => void }) {
  const { toast } = useToast();
  const [cats, setCats] = useState<Category[]>([]);
  const [catId, setCatId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [step, setStep] = useState<'pick' | 'details'>('pick');
  const [finder, setFinder] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPicked([]);
    setStep('pick');
    setFinder('');
    fetch('/api/provider/catalog').then((r) => (r.ok ? r.json() : null)).then((d) => d && setCats(d.categories)).catch(() => {});
  }, [open]);

  const have = useMemo(() => new Set(existing.map(norm)), [existing]);
  const keys = useMemo(() => new Set(picked.map((p) => p.key)), [picked]);
  const cat = cats.find((c) => c.id === catId) ?? cats[0];
  const fq = norm(finder);
  const hits = useMemo(() => {
    if (fq.length < 2) return [];
    const words = fq.split(' ');
    const seen = new Set<string>();
    return cats.flatMap((c) => c.groups.flatMap((g) => g.services.filter((s) => words.every((w) => `${s.name} ${g.label} ${c.label}`.toLowerCase().includes(w))))).filter((s) => !seen.has(norm(s.name)) && seen.add(norm(s.name))).slice(0, 20);
  }, [fq, cats]);
  const exactHit = hits.some((h) => norm(h.name) === fq);

  const toggle = (s: CatalogService) => {
    const key = norm(s.name);
    setPicked((prev) => (prev.some((p) => p.key === key) ? prev.filter((p) => p.key !== key) : [...prev, { key, name: s.name, description: s.description, price: String(s.price), priceFrom: !!s.priceFrom, durationMin: s.durationMin, location: s.location }]));
  };
  const addCustom = () => {
    const name = finder.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length >= 2 && !keys.has(norm(name))) setPicked((prev) => [...prev, { key: norm(name), name, description: '', price: '', priceFrom: false, durationMin: 60, location: 'shop' }]);
    setFinder('');
  };
  const update = (key: string, patch: Partial<Picked>) => setPicked((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const ready = picked.filter((p) => p.name.trim().length >= 2 && Number(p.price.replace(/,/g, '')) >= 100);

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/provider/services/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ services: ready.map((p) => ({ name: p.name.trim(), description: p.description, price: Number(p.price.replace(/,/g, '')), priceFrom: p.priceFrom, durationMin: p.durationMin, location: p.location })) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? 'Could not add the services.');
      toast({
        title: `${d.created} service${d.created === 1 ? '' : 's'} added`,
        description: [d.skipped ? `${d.skipped} you already had were skipped.` : '', d.live ? 'Customers can book them now.' : 'They’re hidden from customers until you’re approved; you can show them after that.', 'Add photos of your work to each one.'].filter(Boolean).join(' '),
      });
      onOpenChange(false);
      onAdded();
    } catch (err) {
      toast({ title: 'Could not add the services', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const row = (s: CatalogService) => {
    const on = keys.has(norm(s.name));
    const already = have.has(norm(s.name));
    return (
      <button key={s.name} type="button" disabled={already} onClick={() => toggle(s)} className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted disabled:opacity-50">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? 'border-primary bg-primary text-primary-foreground' : ''}`}>{on && <Check className="h-3.5 w-3.5" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{s.name}</span>
          <span className="block text-xs text-muted-foreground">{already ? 'Already on your list' : `${s.priceFrom ? 'from ' : ''}${naira(s.price)} · ${durationLabel(s.durationMin)}`}</span>
        </span>
      </button>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{step === 'pick' ? 'Quick add services' : 'Check prices and times'}</DialogTitle>
          <DialogDescription>{step === 'pick' ? 'Tick the services you offer, or type your own. You’ll check the price and time for each next.' : 'These are typical prices. Change them to yours.'}</DialogDescription>
        </DialogHeader>

        {step === 'pick' ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" value={finder} onChange={(e) => setFinder(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !exactHit) { e.preventDefault(); addCustom(); } }} placeholder="Find a service, e.g. skin fade, braids, AC repair" />
            </div>
            {fq.length >= 2 ? (
              <div className="rounded-lg border p-1">
                {hits.map(row)}
                {!exactHit && <button type="button" onClick={addCustom} className="flex w-full items-center gap-2 rounded-md px-2 py-2 font-semibold text-primary hover:bg-muted"><Plus className="h-4 w-4" />Add “{finder.trim()}”</button>}
              </div>
            ) : cats.length === 0 ? (
              <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {cats.map((c) => (
                    <Button key={c.id} type="button" size="sm" variant={cat?.id === c.id ? 'default' : 'outline'} className="rounded-full" onClick={() => setCatId(c.id)}>{c.label}</Button>
                  ))}
                </div>
                {cat?.groups.map((g) => (
                  <div key={g.id}>
                    <p className="mb-1 mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</p>
                    <div className="grid gap-1 rounded-lg border p-1 sm:grid-cols-2">{g.services.map(row)}</div>
                  </div>
                ))}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {picked.map((p) => (
              <div key={p.key} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <Input value={p.name} onChange={(e) => update(p.key, { name: e.target.value })} aria-label="Service name" />
                  <Button type="button" size="icon" variant="ghost" onClick={() => setPicked((prev) => prev.filter((x) => x.key !== p.key))} aria-label={`Remove ${p.name}`}><X className="h-4 w-4" /></Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_1fr] sm:items-center">
                  <Input inputMode="decimal" value={p.price} onChange={(e) => update(p.key, { price: e.target.value.replace(/[^\d.]/g, '') })} placeholder="Price (₦)" aria-label="Price in Naira" />
                  <label className="flex items-center gap-2 text-sm"><Switch checked={p.priceFrom} onCheckedChange={(v) => update(p.key, { priceFrom: v })} />“from”</label>
                  <Select value={String(p.durationMin)} onValueChange={(v) => update(p.key, { durationMin: Number(v) })}>
                    <SelectTrigger aria-label="How long it takes"><SelectValue /></SelectTrigger>
                    <SelectContent>{DURATIONS.map((d) => <SelectItem key={d} value={String(d)}>{durationLabel(d)}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={p.location} onValueChange={(v) => update(p.key, { location: v as Picked['location'] })}>
                    <SelectTrigger aria-label="Where"><SelectValue /></SelectTrigger>
                    <SelectContent>{(Object.keys(PLACES) as Picked['location'][]).map((k) => <SelectItem key={k} value={k}>{PLACES[k]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            ))}
            {picked.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nothing picked.</p>}
          </div>
        )}

        <DialogFooter className="gap-2">
          {step === 'details' && <Button type="button" variant="outline" onClick={() => setStep('pick')} disabled={busy}>Back</Button>}
          {step === 'pick' ? (
            <Button type="button" disabled={!picked.length} onClick={() => { setFinder(''); setStep('details'); }}>Next: check prices ({picked.length})</Button>
          ) : (
            <Button type="button" disabled={!ready.length || busy} onClick={save}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{ready.length ? `Add ${ready.length} service${ready.length === 1 ? '' : 's'}` : 'Add a price to each'}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
