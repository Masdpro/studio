/** The guided setup after registering a business: the right steps per kind, ticked as they're done. */
import { describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { db } from '@/db';
import { bankAccounts, services, vendors } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { businessSetup } from '@/lib/services/business-setup';
import { saveServiceSettings } from '@/lib/services/bookings';
import { GET } from '@/app/api/account/business-setup/route';
import { makeAgent, makeProvider, makeUser, makeVendor, signInAs } from './helpers';

const ids = (s: ReturnType<typeof businessSetup>) => s!.steps.map((x) => x.id);
const step = (s: ReturnType<typeof businessSetup>, id: string) => s!.steps.find((x) => x.id === id)!;

describe('business setup steps', () => {
  it('a new service business starts with its first service, then hours, verification, approval and bank', () => {
    const id = makeProvider('pending');
    let s = businessSetup(id, 'provider');
    expect(ids(s)).toEqual(['service', 'hours', 'verify', 'approval', 'bank']);
    expect(s!.done).toBe(0);
    expect(s!.title).toBe('Set up your service business');

    db.insert(services).values({ id: randomUUID(), providerId: id, name: 'Braids', price: 5000, durationMin: 60, createdAt: new Date() } as never).run();
    saveServiceSettings(id, { capacity: 1 });
    s = businessSetup(id, 'provider');
    expect(step(s, 'service').done).toBe(true);
    expect(step(s, 'hours').done).toBe(true);
    expect(step(s, 'approval').done).toBe(false);
  });

  it('a store: inventory, shop pin, verification, approval, bank; approved and paid-out stores are complete once stocked and pinned', () => {
    const id = makeVendor('approved');
    let s = businessSetup(id, 'vendor');
    expect(ids(s)).toEqual(['inventory', 'pin', 'verify', 'approval', 'bank']);
    expect(step(s, 'approval').done).toBe(true);
    expect(step(s, 'pin').done).toBe(false);
    db.update(vendors).set({ latitude: 6.5, longitude: 3.4 }).where(eq(vendors.id, id)).run();
    db.insert(bankAccounts).values({ userId: id, bankCode: '058', bankName: 'GTBank', accountNumber: '0123456789', accountName: 'Test Shop', recipientCode: 'RCP_x', createdAt: new Date(), updatedAt: new Date() } as never).run();
    s = businessSetup(id, 'vendor');
    expect(step(s, 'pin').done).toBe(true);
    expect(step(s, 'bank').done).toBe(true);
  });

  it('a delivery agent ends with their first delivery', () => {
    const s = businessSetup(makeAgent('pending'), 'delivery_agent');
    expect(ids(s)).toEqual(['verify', 'approval', 'bank', 'first_delivery']);
  });

  it('the API answers only for a business the person has', async () => {
    const plain = makeUser();
    signInAs(plain);
    expect((await GET(new Request('http://t/api/account/business-setup?kind=provider'))).status).toBe(404);
    expect((await GET(new Request('http://t/api/account/business-setup?kind=nope'))).status).toBe(400);
    const pro = makeProvider('pending');
    signInAs(pro);
    const res = await GET(new Request('http://t/api/account/business-setup?kind=provider'));
    expect(res.status).toBe(200);
    expect((await res.json()).setup.steps[0].id).toBe('service');
    signInAs(null);
    expect((await GET(new Request('http://t/api/account/business-setup?kind=provider'))).status).toBe(401);
  });
});
