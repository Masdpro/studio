import { NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/admin-guard';
import { listTickets } from '@/lib/services/support';

export const dynamic = 'force-dynamic';

/** The support inbox: every case, open ones first. */
export async function GET() {
  if (!(await requireAdminSession())) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
  const tickets = listTickets();
  return NextResponse.json({ tickets, unread: tickets.filter((t) => t.unread && t.status === 'open').length });
}
