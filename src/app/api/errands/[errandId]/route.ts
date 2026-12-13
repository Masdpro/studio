import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { acceptErrandQuote, cancelErrandByCustomer, getErrandRequestById } from '@/lib/services/errands';

/** The customer accepts one of the quotes submitted for their errand. */
export async function PATCH(request: Request, { params }: { params: Promise<{ errandId: string }> }) {
  const { errandId } = await params;

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  }

  const errand = await getErrandRequestById(errandId);
  if (!errand) {
    return NextResponse.json({ error: 'Errand not found.' }, { status: 404 });
  }
  if (errand.customerId !== session.user.id) {
    return NextResponse.json({ error: 'You do not have access to this errand.' }, { status: 403 });
  }

  const { acceptedQuoteId } = (await request.json()) as { acceptedQuoteId: string };
  if (!acceptedQuoteId) {
    return NextResponse.json({ error: 'A quote to accept is required.' }, { status: 400 });
  }

  try {
    await acceptErrandQuote(errandId, acceptedQuoteId);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to accept quote.' }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

/** The customer cancels their errand, only while no agent has been given it yet. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ errandId: string }> }) {
  const { errandId } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'You must be signed in.' }, { status: 401 });
  const errand = await getErrandRequestById(errandId);
  if (!errand) return NextResponse.json({ error: 'Errand not found.' }, { status: 404 });
  if (errand.customerId !== session.user.id) return NextResponse.json({ error: 'You do not have access to this errand.' }, { status: 403 });
  const ok = await cancelErrandByCustomer(errandId, session.user.id);
  if (!ok) {
    return NextResponse.json({ error: 'This errand can’t be cancelled any more: an agent has already been given it.' }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
