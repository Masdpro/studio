/**
 * A new store can upload its products once its identity documents are in, while Closebuy reviews them.
 * Customers don't see the store or its products, and can't order them, until it's approved.
 */
import { describe, expect, it } from 'vitest';
import { db } from '@/db';
import { verificationDocuments } from '@/db/schema';
import { getProducts, getProductsByVendor, hiddenVendorIds } from '@/lib/services/products';
import { requiredDocumentsFor, setRoleApproval } from '@/lib/verification';
import { POST as addProduct } from '@/app/api/vendor/products/route';
import { jsonRequest, makeVendor, signInAs } from './helpers';

const product = { name: 'Golden Penny Semovita 1kg', price: 1800, imageUrl: '/api/uploads/11111111-1111-4111-8111-111111111111.jpg', stock: 5 };

describe('listing products before approval', () => {
  it('needs the documents first, then lists them hidden until approval', async () => {
    const v = makeVendor('pending');
    signInAs(v);
    expect((await addProduct(jsonRequest('POST', product))).status).toBe(403);

    for (const kind of requiredDocumentsFor(v)) {
      db.insert(verificationDocuments).values({ id: `${kind}-${v}`, userId: v, kind, fileName: `${kind}.jpg`, contentType: 'image/jpeg', createdAt: new Date() } as any).run();
    }
    const res = await addProduct(jsonRequest('POST', product));
    expect(res.status).toBe(201);
    const { id } = await res.json();

    expect(hiddenVendorIds().has(v)).toBe(true);
    expect((await getProducts()).some((p) => p.id === id)).toBe(false);
    expect(await getProductsByVendor(v)).toEqual([]);

    setRoleApproval(v, 'vendor', 'approved', null);
    expect(hiddenVendorIds().has(v)).toBe(false);
    expect((await getProducts()).some((p) => p.id === id)).toBe(true);
  });
});
