import { mixByVendor } from '@/lib/product-mix';
import { NextResponse } from 'next/server';
import { reviewSummaries, reviewSummary } from '@/lib/services/reviews';
import { getProducts, getProductsByVendor, hiddenVendorIds } from '@/lib/services/products';
import { getVendorById, getVendors } from '@/lib/services/vendors';
import { getMarkets } from '@/lib/services/markets';
import { getAllBranches, getBranchesByVendor } from '@/lib/services/branches';
import { listedProviders } from '@/lib/services/providers';
import { registeredVendorIds } from '@/lib/verification';

// Always the latest shops, products and service businesses (never a copy made at build time).
export const dynamic = 'force-dynamic';

const noStore = { headers: { 'Cache-Control': 'no-store' } };

/**
 * GET — everything the mobile app's Shop and Book home screens show: the same lists the website's
 * /shop and /services pages read on the server. `?side=shop` or `?side=book` returns just one side.
 * `?vendor=<id>` returns one shop's page instead: the shop, its branches and all its products
 * (including products sold only at one branch), like the website's store page.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const vendorId = params.get('vendor');
  if (vendorId) {
    const vendor = await getVendorById(vendorId);
    if (!vendor || hiddenVendorIds().has(vendorId)) return NextResponse.json({ error: 'This shop is not available.' }, { status: 404 });
    const [products, branches] = await Promise.all([getProductsByVendor(vendorId), getBranchesByVendor(vendorId)]);
    const { contactEmail: _e, ...shop } = vendor;
    return NextResponse.json({ vendor: { ...shop, registered: registeredVendorIds().has(vendorId), reviews: reviewSummary('vendor', vendorId) }, products, branches: branches.map(({ accountEmail: _a, ...b }) => b) }, noStore);
  }

  const side = params.get('side');
  const body: Record<string, unknown> = {};
  if (side !== 'book') {
    const [products, all, markets, branches] = await Promise.all([getProducts(), getVendors(), getMarkets(), getAllBranches()]);
    // Shops still being reviewed (or suspended) aren't listed.
    const hidden = hiddenVendorIds();
    const vendors = all.filter((v) => !hidden.has(v.id));
    // Shops verified with CAC papers show a "Registered business" badge.
    const registered = registeredVendorIds();
    const scores = reviewSummaries('vendor', vendors.map((v) => v.id));
    // Contact emails aren't needed to browse; keep them off the wire.
    Object.assign(body, {
      // Shops take turns, so every vendor's products get seen (rotates hourly).
      products: mixByVendor(products),
      vendors: vendors.map(({ contactEmail: _e, ...v }) => ({ ...v, registered: registered.has(v.id), reviews: scores[v.id] })),
      markets,
      branches: branches.map(({ accountEmail: _a, ...b }) => b),
    });
  }
  if (side !== 'shop') body.providers = listedProviders();
  return NextResponse.json(body, noStore);
}
