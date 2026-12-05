import { describe, expect, it } from 'vitest';
import { sameAddress, shopAddressFromPlace } from '@/lib/shop-pin';

describe('using the pin’s address as the shop address', () => {
  it('splits a street-level place into street address and city', () => {
    expect(shopAddressFromPlace({ address: '29 Lawani St, Yaba, Lagos', street: '29 Lawani St', area: 'Yaba', city: 'Lagos', state: 'Lagos' })).toEqual({
      streetAddress: '29 Lawani St, Yaba',
      city: 'Lagos',
    });
    // Area the same as the city isn't repeated.
    expect(shopAddressFromPlace({ address: 'Allen Ave, Ikeja', street: 'Allen Ave', area: 'Ikeja', city: 'Ikeja' })).toEqual({ streetAddress: 'Allen Ave', city: 'Ikeja' });
  });

  it('falls back to the whole line when there is no street, and gives up on a bare town', () => {
    expect(shopAddressFromPlace({ address: 'Onike, Yaba, Lagos', city: 'Lagos' })).toEqual({ streetAddress: 'Onike, Yaba', city: 'Lagos' });
    expect(shopAddressFromPlace({ address: 'Ibadan, Oyo', city: 'Ibadan', state: 'Oyo' })).toBeNull();
  });

  it('treats Street/St and punctuation as the same address', () => {
    expect(sameAddress('29 Lawani Street, Yaba, Lagos', '29 lawani st yaba lagos')).toBe(true);
    expect(sameAddress('29 Lawani Street', '31 Lawani Street')).toBe(false);
  });
});
