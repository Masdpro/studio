'use client';

import { useCallback, useEffect, useState } from 'react';
import { ShopPinPicker, type Pin } from '@/components/vendor/ShopPinPicker';
import { Loader2, MapPin, Pencil, Plus, Trash2, Phone, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import type { VendorBranch } from '@/lib/types';
import { ImageUploadField } from '@/components/admin/ImageUploadField';
import { BranchAccountControl } from '@/components/vendor/BranchAccountControl';
import { SafeImage } from '@/components/ui/safe-image';
import { CityInput, CountrySelect, OperatingHoursInput } from '@/components/forms/PlaceFields';
import { FieldError } from '@/components/forms/FieldError';
import { useFieldChecks } from '@/hooks/use-field-checks';
import { rules } from '@/lib/field-rules';
import { InfoTip } from '@/components/ui/info-tip';

type Checked = 'name' | 'streetAddress' | 'city' | 'locationTag' | 'phone';
const BRANCH_RULES = { name: rules.businessName, streetAddress: rules.streetAddress, city: rules.place, locationTag: rules.optional(rules.place), phone: rules.optional(rules.phone) };

const STATUSES = ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] as const;
const NO_MARKET = 'none';
type Form = { name: string; streetAddress: string; city: string; country: string; locationTag: string; marketId: string; phone: string; operatingHours: string; status: string; imageUrl: string; pin: Pin | null };
const EMPTY: Form = { name: '', streetAddress: '', city: '', country: 'Nigeria', locationTag: '', marketId: NO_MARKET, phone: '', operatingHours: '', status: 'Open', imageUrl: '', pin: null };

export function BranchesManager({ vendorName, mainAddress }: { vendorName?: string; mainAddress?: string }) {
  const { toast } = useToast();
  const [branches, setBranches] = useState<VendorBranch[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<VendorBranch | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const checks = useFieldChecks<Checked>(BRANCH_RULES);
  const [saving, setSaving] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/vendor/branches');
    if (res.ok) {
      const d = await res.json();
      setBranches(d.branches); setMarkets(d.markets); setTags(d.tags);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const open = (b: VendorBranch | 'new') => {
    setEditing(b);
    setPinError(null);
    checks.reset();
    setForm(b === 'new' ? EMPTY : {
      name: b.name, streetAddress: b.streetAddress, city: b.city, country: b.country, locationTag: b.locationTag ?? '',
      marketId: b.marketId ?? NO_MARKET, phone: b.phone ?? '', operatingHours: b.operatingHours ?? '', status: b.status ?? 'Open', imageUrl: b.imageUrl ?? '',
      pin: b.latitude != null && b.longitude != null ? { lat: b.latitude, lng: b.longitude } : null,
    });
  };
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (k in BRANCH_RULES) checks.changed(k as Checked, e.target.value);
  };
  /** Leave handler and error message for a checked entry. */
  const leave = (k: Checked) => ({ onBlur: () => checks.blur(k, form[k]), 'aria-invalid': checks.error(k) ? true : undefined });
  const err = (k: Checked) => <FieldError message={checks.error(k)} />;

  const save = async () => {
    if (!checks.validateAll(form)) return;
    if (!form.pin) {
      setPinError('Drop this branch’s pin on the map so buyers near it see it first.');
      return;
    }
    setSaving(true);
    try {
      const { pin, ...rest } = form;
      const body = { ...rest, marketId: form.marketId === NO_MARKET ? '' : form.marketId, latitude: pin?.lat, longitude: pin?.lng };
      const res = await fetch(editing === 'new' ? '/api/vendor/branches' : `/api/vendor/branches/${(editing as VendorBranch).id}`, {
        method: editing === 'new' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Could not save the branch.');
      toast({ title: editing === 'new' ? 'Branch added' : 'Branch updated' });
      setEditing(null);
      await load();
    } catch (e) {
      toast({ title: 'Could not save', description: e instanceof Error ? e.message : 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (b: VendorBranch) => {
    if (!window.confirm(`Remove the "${b.name}" branch? Past orders keep their pickup address.`)) return;
    const res = await fetch(`/api/vendor/branches/${b.id}`, { method: 'DELETE' });
    if (res.ok) { toast({ title: 'Branch removed' }); await load(); }
    else toast({ title: 'Could not remove branch', variant: 'destructive' });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-2xl flex items-center gap-2"><MapPin className="h-6 w-6 text-primary" />Branches<InfoTip>Your products are shared across all branches. Customers see every branch on your store page and choose where to collect from at checkout.</InfoTip></CardTitle>
        </div>
        <Button onClick={() => open('new')}><Plus className="h-4 w-4 mr-1" />Add branch</Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md border bg-muted/40 p-3 text-sm">
          <span className="font-medium">Main branch</span>{vendorName ? ` · ${vendorName}` : ''}
          <p className="text-muted-foreground">{mainAddress || 'Set your main address in the Profile tab.'}</p>
        </div>
        {loading ? <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto my-6" /> : branches.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No additional branches yet.</p>
        ) : branches.map((b) => (
          <div key={b.id} className="rounded-md border p-3 flex items-start justify-between gap-3">
            {b.imageUrl && (
              <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                <SafeImage src={b.imageUrl} alt={`${b.name} photo`} fill sizes="80px" className="object-cover" />
              </div>
            )}
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{b.name}</span>
                {b.status && <Badge variant={b.status === 'Open' ? 'default' : 'secondary'}>{b.status}</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">{b.streetAddress}, {b.city}, {b.country}</p>
              <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                {b.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{b.phone}</span>}
                {b.operatingHours && <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{b.operatingHours}</span>}
                {b.marketId && <span>In {markets.find((m) => m.id === b.marketId)?.name ?? 'a local market'}</span>}
              </div>
              <BranchAccountControl branch={b} onChanged={load} />
            </div>
            <div className="flex gap-1 shrink-0">
              <Button variant="ghost" size="icon" onClick={() => open(b)} aria-label={`Edit ${b.name}`}><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" onClick={() => remove(b)} aria-label={`Remove ${b.name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Add a branch' : 'Edit branch'}</DialogTitle>
            <DialogDescription>We place the branch on the map from its address automatically.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>Branch photo (optional)</Label>
              <ImageUploadField value={form.imageUrl} onChange={(v: string) => setForm((f) => ({ ...f, imageUrl: v }))} endpoint="/api/vendor/upload" />
            </div>
            <div><Label htmlFor="b-name">Branch name</Label><Input id="b-name" value={form.name} onChange={set('name')} {...leave('name')} placeholder="e.g. Wuse 2 branch" />{err('name')}</div>
            <div><Label htmlFor="b-street">Street address</Label><Input id="b-street" value={form.streetAddress} onChange={set('streetAddress')} {...leave('streetAddress')} />{err('streetAddress')}</div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="b-city">City</Label><CityInput id="b-city" country={form.country} value={form.city} onValueChange={(v) => { setForm((f) => ({ ...f, city: v })); checks.changed('city', v); }} onBlur={() => checks.blur('city', form.city)} />{err('city')}</div>
              <div><Label htmlFor="b-country">Country</Label><CountrySelect id="b-country" value={form.country} onValueChange={(v) => setForm((f) => ({ ...f, country: v }))} /></div>
            </div>
            <div>
              <Label htmlFor="b-tag">Area (used by the city/area filter)</Label>
              <Input id="b-tag" list="branch-tags" value={form.locationTag} onChange={set('locationTag')} {...leave('locationTag')} placeholder="e.g. Abuja" />{err('locationTag')}
              <datalist id="branch-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
            </div>
            <div>
              <Label>Local market (optional)</Label>
              <Select value={form.marketId} onValueChange={(v) => setForm((f) => ({ ...f, marketId: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_MARKET}>Not inside a market</SelectItem>
                  {markets.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <ShopPinPicker
              value={form.pin}
              onChange={(p) => { setForm((f) => ({ ...f, pin: p })); setPinError(null); }}
              address={[form.streetAddress, form.city].filter(Boolean).join(', ')}
              onUseAddress={(a) => setForm((f) => ({ ...f, streetAddress: a.streetAddress, city: a.city || f.city }))}
              error={pinError ?? undefined}
            />
            <div><Label htmlFor="b-phone">Branch phone</Label><Input id="b-phone" value={form.phone} onChange={set('phone')} {...leave('phone')} inputMode="tel" placeholder="08012345678" />{err('phone')}</div>
            <div><Label>Opening hours</Label><OperatingHoursInput value={form.operatingHours} onChange={(v) => setForm((f) => ({ ...f, operatingHours: v }))} /></div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save branch</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
