import { Suspense } from 'react';
import HomePageClient from '../HomePageClient';
import { getProducts, hiddenVendorIds } from '@/lib/services/products';
import { mixByVendor } from '@/lib/product-mix';
import { getVendors } from '@/lib/services/vendors';
import { getMarkets } from '@/lib/services/markets';
import { getAllBranches } from '@/lib/services/branches';

// Always read the latest shops and products from the database (never a copy made at build time).
export const dynamic = 'force-dynamic';

// Server component: fetches from the database (falling back to bundled
// sample data if the tables are empty) and hands the results to the
// client component, which owns all the interactive filtering/search state.
export default async function HomePage() {
  const [products, vendors, markets, branches] = await Promise.all([
    getProducts(),
    getVendors(),
    getMarkets(),
    getAllBranches(),
  ]);

  // Shops still being reviewed (or suspended) aren't listed.
  const hidden = hiddenVendorIds();
  return (
    <Suspense>
      <HomePageClient initialProducts={mixByVendor(products)} initialVendors={vendors.filter((v) => !hidden.has(v.id))} initialMarkets={markets} initialBranches={branches} />
    </Suspense>
  );
}
