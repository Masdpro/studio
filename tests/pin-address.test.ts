import { describe, expect, it } from 'vitest';
import { tidyAddress } from '@/lib/google-maps';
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

  it('offers nothing when the map has no street at the pin', () => {
    expect(shopAddressFromPlace({ address: 'Akobo, Ibadan, Oyo', area: 'Akobo', city: 'Ibadan', state: 'Oyo' })).toBeNull();
  });

  it('drops plus codes, postcodes and the country from map addresses', () => {
    expect(tidyAddress('CXR3+52R, Akobo, Ibadan 200132, Oyo, Nigeria')).toBe('Akobo, Ibadan, Oyo');
    expect(tidyAddress('3 Herbert Macaulay Way, Yaba, Lagos 101245, Lagos')).toBe('3 Herbert Macaulay Way, Yaba, Lagos, Lagos');
  });

  it('treats Street/St and punctuation as the same address', () => {
    expect(sameAddress('29 Lawani Street, Yaba, Lagos', '29 lawani st yaba lagos')).toBe(true);
    expect(sameAddress('29 Lawani Street', '31 Lawani Street')).toBe(false);
  });
});
