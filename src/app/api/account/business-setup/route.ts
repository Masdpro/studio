import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { businessSetup } from '@/lib/services/business-setup';

/** GET ?kind=vendor|provider|delivery_agent: the guided setup steps for that business of the signed-in user. */
export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const kind = new URL(request.url).searchParams.get('kind');
  if (kind !== 'vendor' && kind !== 'provider' && kind !== 'delivery_agent') return NextResponse.json({ error: 'Choose vendor, provider or delivery_agent.' }, { status: 400 });
  const setup = businessSetup(id, kind);
  if (!setup) return NextResponse.json({ error: 'You haven’t registered that yet.' }, { status: 404 });
  return NextResponse.json({ setup });
}
