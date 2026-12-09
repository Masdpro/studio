import { NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/admin-guard';
import { readJson } from '@/lib/booking-api';
import { adminReplies, setStatus, SupportError, ticketForAdmin } from '@/lib/services/support';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

function fail(err: unknown) {
  if (err instanceof SupportError) return NextResponse.json({ error: err.message }, { status: err.status });
  throw err;
}

export async function GET(_req: Request, { params }: Ctx) {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
  try { return NextResponse.json(ticketForAdmin((await params).id)); } catch (e) { return fail(e); }
}

/** { body }: reply to the customer. */
export async function POST(request: Request, { params }: Ctx) {
  const s = await requireAdminSession();
  if (!s) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
  try { return NextResponse.json(await adminReplies(s.user.id, (await params).id, (await readJson(request)).body)); } catch (e) { return fail(e); }
}

/** { status: 'open' | 'closed' }: close a solved case, or reopen it. */
export async function PATCH(request: Request, { params }: Ctx) {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
  const { status } = await readJson(request);
  if (status !== 'open' && status !== 'closed') return NextResponse.json({ error: 'status must be open or closed.' }, { status: 400 });
  try { return NextResponse.json(setStatus((await params).id, status)); } catch (e) { return fail(e); }
}
