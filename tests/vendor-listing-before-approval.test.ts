/**
 * A new store can upload products at any stage of verification. Until it's approved they're saved hidden,
 * customers can't see or order them, and they can't be shown; after approval the vendor can show them.
 */
import { describe, expect, it } from 'vitest';
import { getMainProductsByVendor, getProducts, getProductsByVendor, hiddenVendorIds } from '@/lib/services/products';
import { setRoleApproval } from '@/lib/verification';
import { POST as addProduct } from '@/app/api/vendor/products/route';
import { POST as productActions } from '@/app/api/vendor/products/actions/route';
import { jsonRequest, makeVendor, signInAs } from './helpers';

const product = { name: 'Golden Penny Semovita 1kg', price: 1800, imageUrl: '/api/uploads/11111111-1111-4111-8111-111111111111.jpg', stock: 5 };

describe('listing products before approval', () => {
  it('saves them hidden, and they can only be shown once the store is approved', async () => {
    const v = makeVendor('pending');
    signInAs(v);
    // No documents yet: still allowed, saved hidden.
    const res = await addProduct(jsonRequest('POST', { ...product, paused: false }));
    expect(res.status).toBe(201);
    const { id, hidden } = await res.json();
    expect(hidden).toBe(true);
    expect((await getMainProductsByVendor(v)).find((p) => p.id === id)?.paused).toBe(true);

    expect(hiddenVendorIds().has(v)).toBe(true);
    expect((await getProducts()).some((p) => p.id === id)).toBe(false);
    expect(await getProductsByVendor(v)).toEqual([]);

    // Can't be shown while waiting.
    const show = await productActions(jsonRequest('POST', { ids: [id], action: 'resume' }));
    expect(show.status).toBe(403);
    expect((await show.json()).code).toBe('not_approved');

    // Approved: still hidden until the vendor shows it.
    setRoleApproval(v, 'vendor', 'approved', null);
    expect((await getProducts()).some((p) => p.id === id)).toBe(false);
    expect((await productActions(jsonRequest('POST', { ids: [id], action: 'resume' }))).status).toBe(200);
    expect((await getProducts()).some((p) => p.id === id)).toBe(true);

    // Products added after approval go live straight away.
    const later = await (await addProduct(jsonRequest('POST', { ...product, name: 'Dangote Sugar 500g' }))).json();
    expect(later.hidden).toBe(false);
  });
});
