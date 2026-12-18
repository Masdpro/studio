import { NextResponse } from 'next/server';
import { deleteService, getService, updateService } from '@/lib/services/bookings';
import { bookingErrorResponse, readJson, providerOr401 } from '@/lib/booking-api';
import { listingsHidden, SHOW_BLOCKED_MESSAGE } from '@/lib/verification';

type Ctx = { params: Promise<{ serviceId: string }> };

/** Edits a service (including pausing it), also while the business is still being verified; showing it waits for approval. */
export async function PATCH(request: Request, ctx: Ctx) {
  const v = await providerOr401();
  if ('res' in v) return v.res;
  const { serviceId } = await ctx.params;
  try {
    const input = (await readJson(request)) as any;
    if (input.paused === false && getService(serviceId)?.paused && listingsHidden(v.id, 'provider')) return NextResponse.json({ error: SHOW_BLOCKED_MESSAGE, code: 'not_approved' }, { status: 403 });
    return NextResponse.json({ service: updateService(v.id, serviceId, input) });
  } catch (err) {
    return bookingErrorResponse(err);
  }
}

/** Removes a service (paused instead if it still has upcoming bookings). */
export async function DELETE(_request: Request, ctx: Ctx) {
  const v = await providerOr401();
  if ('res' in v) return v.res;
  const { serviceId } = await ctx.params;
  try {
    return NextResponse.json(deleteService(v.id, serviceId));
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
