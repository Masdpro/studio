'use client';

import { useEffect, useState } from 'react';

/** True on a page opened with ?welcome=1 (straight after registering a business). */
export function useWelcome() {
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    setWelcome(new URLSearchParams(window.location.search).get('welcome') === '1');
  }, []);
  return welcome;
}
