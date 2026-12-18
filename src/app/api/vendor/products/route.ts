import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getBranchForUser, userHasRole } from '@/lib/roles';
import { createProduct, getMainProductsByVendor, getProductsByBranch } from '@/lib/services/products';
import { listingBlockReason, listingsHidden } from '@/lib/verification';
import { isProductPhoto } from '@/lib/product-media';

/** Lists the signed-in vendor's products (or, for a branch account, that branch's own products). */
export async function GET() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  if (userHasRole(id, 'vendor')) return NextResponse.json({ products: await getMainProductsByVendor(id) });
  const branch = getBranchForUser(id);
  if (branch) return NextResponse.json({ products: await getProductsByBranch(branch.id) });
  return NextResponse.json({ error: 'Vendor sign-in required.' }, { status: 401 });
}

/** Creates a product: a vendor's shared product, or a product that belongs to one branch. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  const isVendor = userHasRole(id, 'vendor');
  const branch = isVendor ? null : getBranchForUser(id);
  if (!isVendor && !branch) return NextResponse.json({ error: 'Vendor sign-in required.' }, { status: 401 });

  if (isVendor) {
    const blocked = listingBlockReason(id, 'vendor');
    if (blocked) return NextResponse.json({ error: blocked }, { status: 403 });
  }

  const data = await request.json();
  if (!data.name || typeof data.price !== 'number') {
    return NextResponse.json({ error: 'A product name and price are required.' }, { status: 400 });
  }
  if (!isProductPhoto(data.imageUrl)) {
    return NextResponse.json({ error: 'Add a photo of the product.' }, { status: 400 });
  }

  const vendorId = branch ? branch.vendorId : id;
  // Before approval the product is saved hidden; it can be shown to buyers once the store is approved.
  const hidden = listingsHidden(vendorId, 'vendor');
  const productId = await createProduct({
    description: '',
    ...data,
    paused: hidden || !!data.paused,
    vendorId,
    branchId: branch ? branch.id : undefined,
  });
  return NextResponse.json({ id: productId, hidden }, { status: 201 });
}
