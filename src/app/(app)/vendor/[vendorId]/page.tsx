import { notFound } from 'next/navigation';
import { getVendorById } from '@/lib/services/vendors';
import { getProductsByVendor, hiddenVendorIds } from '@/lib/services/products';
import { getBranchesByVendor } from '@/lib/services/branches';
import { getMarkets } from '@/lib/services/markets';
import { VendorStorefront } from '@/components/vendor/VendorStorefront';

// Always read the latest shops and products from the database (never a copy made at build time).
export const dynamic = 'force-dynamic';

export default async function VendorPage({ params }: { params: Promise<{ vendorId: string }> }) {
  const { vendorId } = await params;
  const vendor = await getVendorById(vendorId);
  // Stores that haven't been approved yet (or are suspended) aren't public.
  if (!vendor || hiddenVendorIds().has(vendorId)) notFound();
  const [products, branches, markets] = await Promise.all([getProductsByVendor(vendorId), getBranchesByVendor(vendorId), getMarkets()]);
  return <VendorStorefront vendor={vendor} branches={branches} products={products} markets={markets} back={{ href: '/shop', label: 'Back to home' }} />;
}
