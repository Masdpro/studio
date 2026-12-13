import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { bankAccounts, orders, products, serviceSettings, services, vendors } from '@/db/schema';
import { getVerificationState, type TradingRole } from '@/lib/verification';

/**
 * The guided setup after someone registers a store, a service business or as a delivery agent: the steps
 * that get them to their first order, booking or delivery, in order, each ticked once it's really done.
 * The website and the app show the same steps and send each one to their own page for it.
 */
export type SetupStepId = 'inventory' | 'pin' | 'service' | 'hours' | 'verify' | 'approval' | 'bank' | 'first_delivery';
export type SetupStep = { id: SetupStepId; label: string; detail: string; done: boolean; waiting?: boolean };
export type BusinessSetup = { kind: TradingRole; title: string; intro: string; steps: SetupStep[]; done: number; complete: boolean };

const TITLES: Record<TradingRole, { title: string; intro: string }> = {
  vendor: { title: 'Set up your store', intro: 'A few quick steps and buyers near you can start ordering.' },
  provider: { title: 'Set up your service business', intro: 'A few quick steps and customers near you can book you.' },
  delivery_agent: { title: 'Get ready to deliver', intro: 'A few quick steps to your first delivery fee.' },
};

export function businessSetup(userId: string, kind: TradingRole): BusinessSetup | null {
  const state = getVerificationState(userId);
  const role = state?.tradingRoles.find((r) => r.role === kind);
  if (!state || !role) return null;
  const approved = role.approvalStatus === 'approved';
  const verified = role.documentsComplete || approved;
  const hasBank = !!db.select({ u: bankAccounts.userId }).from(bankAccounts).where(eq(bankAccounts.userId, userId)).get();

  const verify: SetupStep = { id: 'verify', label: 'Verify your identity', detail: kind === 'vendor' ? 'Your ID and business documents' : 'Your ID and a quick selfie', done: verified };
  const approval: SetupStep = {
    id: 'approval',
    label: kind === 'vendor' ? 'Get approved to sell' : 'Get approved',
    detail: role.approvalStatus === 'rejected' ? `We couldn’t approve it yet${role.approvalNote ? `: ${role.approvalNote}` : '.'} Check your documents.` : 'We review your documents, usually within a day',
    done: approved,
    waiting: verified && !approved && role.approvalStatus !== 'rejected',
  };
  const bank: SetupStep = { id: 'bank', label: 'Add your bank account', detail: 'Where your earnings are paid', done: hasBank };

  let steps: SetupStep[];
  if (kind === 'vendor') {
    const count = db.select({ n: sql<number>`count(*)` }).from(products).where(eq(products.vendorId, userId)).get()?.n ?? 0;
    const v = db.select({ lat: vendors.latitude }).from(vendors).where(eq(vendors.id, userId)).get();
    // Products can only be uploaded once the store is approved, so approval comes before the inventory.
    steps = [
      verify,
      { id: 'pin', label: 'Drop your shop pin', detail: 'So buyers near you find you first', done: v?.lat != null },
      approval,
      { id: 'inventory', label: 'Upload your inventory', detail: 'Pick items from ready-made lists, or add your own with photos and prices', done: count > 0 },
      bank,
    ];
  } else if (kind === 'provider') {
    const count = db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.providerId, userId)).get()?.n ?? 0;
    const hours = !!db.select({ p: serviceSettings.providerId }).from(serviceSettings).where(eq(serviceSettings.providerId, userId)).get();
    // Services can be added while the documents are reviewed; customers only see them once approved.
    steps = [
      verify,
      { id: 'service', label: 'Add your first service', detail: approved ? 'Name, price and how long it takes, with photos of your work' : 'Name, price and how long it takes, with photos. Customers see it once you’re approved.', done: count > 0 },
      { id: 'hours', label: 'Set your hours', detail: 'Customers only see times you’re free', done: hours },
      approval,
      bank,
    ];
  } else {
    const delivered = !!db.select({ id: orders.id }).from(orders).where(and(eq(orders.deliveryAgentId, userId), isNotNull(orders.deliveryAgentId))).get();
    steps = [verify, approval, bank, { id: 'first_delivery', label: 'Take your first delivery', detail: 'Open Available and tap Take this delivery', done: delivered }];
  }
  const done = steps.filter((s) => s.done).length;
  return { kind, ...TITLES[kind], steps, done, complete: done === steps.length };
}
