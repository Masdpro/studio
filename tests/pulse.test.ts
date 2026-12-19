/**
 * The live-update fingerprint: it moves when something the person can see changes, and stays put otherwise.
 */
import { describe, expect, it } from 'vitest';
import { pulseFor } from '@/lib/services/pulse';
import { setRoleApproval } from '@/lib/verification';
import { createNotification } from '@/lib/services/notifications';
import { GET as pulseRoute } from '@/app/api/pulse/route';
import { makeProvider, signInAs } from './helpers';

describe('pulse', () => {
  it('changes on approval and new notifications, not on its own', async () => {
    const v = makeProvider('pending');
    const a = pulseFor(v);
    expect(pulseFor(v)).toBe(a);
    setRoleApproval(v, 'provider', 'approved', null);
    const b = pulseFor(v);
    expect(b).not.toBe(a);
    await createNotification({ userId: v, message: 'Hello', category: 'Activity' });
    expect(pulseFor(v)).not.toBe(b);
  });

  it('is served to the signed-in person only', async () => {
    const v = makeProvider('approved');
    signInAs(v);
    const res = await pulseRoute();
    expect((await res.json()).stamp).toBe(pulseFor(v));
  });
});
