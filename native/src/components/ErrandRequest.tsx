import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Field, Sheet, Txt } from '@/components/ui';
import { api } from '@/lib/api';
import { rules } from '@/lib/field-rules';
import { useColors } from '@/lib/side';
import { useFieldChecks } from '@/lib/use-field-checks';

const ERRAND_RULES = { items: rules.text('what you need', 10, 1000), store: rules.maxLength(120, 'the store name'), address: rules.streetAddress };

/** "Ask a rider to buy it": the errand request form, in a sheet over Orders. */
export function ErrandRequestSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors('shop');
  const qc = useQueryClient();
  const [items, setItems] = useState('');
  const [store, setStore] = useState('');
  const [address, setAddress] = useState('');
  const checks = useFieldChecks<'items' | 'store' | 'address'>(ERRAND_RULES);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (!checks.validateAll({ items, store, address })) return;
    setErr(null);
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>('/api/errands', { body: { itemsDescription: items, preferredStore: store || undefined, deliveryAddress: address } });
      onClose();
      setItems('');
      setStore('');
      qc.invalidateQueries({ queryKey: ['errands'] });
      router.push(`/errands/${id}`);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet side="shop" visible={visible} onClose={onClose} title="Request an errand">
      <Txt side="shop" muted size={14} style={{ marginBottom: 12 }}>Tell us what you need from anywhere. Riders send you a price; you pick one.</Txt>
      <Field side="shop" label="What do you need?" {...checks.input('items', items, setItems)} multiline placeholder="e.g. 2 bags of rice (50kg), 1 crate of eggs" />
      <Field side="shop" label="Where to buy (optional)" {...checks.input('store', store, setStore)} placeholder="e.g. Shoprite Lekki" />
      <Field side="shop" label="Deliver to" {...checks.input('address', address, setAddress)} multiline style={{ minHeight: 60 }} />
      {err ? <Txt side="shop" color={c.danger} style={{ marginBottom: 10 }}>{err}</Txt> : null}
      <Button side="shop" title="Ask for quotes" onPress={submit} loading={busy} disabled={items.trim().length < 3 || address.trim().length < 5} />
    </Sheet>
  );
}
