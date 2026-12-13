import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { useCart } from './cart';

/**
 * A new customer's first item in the cart: once, a small tip pops up over the Cart tab ("Your first item is
 * in the cart"). Shared between Home (the getting-started steps) and the tab bar (the tip).
 * unset → not yet; 'celebrate' → show the tip; 'done' → finished.
 */
const KEY = 'closebuy-first-cart';
let value: string | null | undefined;
const subs = new Set<() => void>();
const set = (v: string | null) => {
  value = v;
  subs.forEach((f) => f());
  if (v) AsyncStorage.setItem(KEY, v).catch(() => {});
};
AsyncStorage.getItem(KEY).then((v) => set(v)).catch(() => set(null));

export function useFirstCart() {
  const state = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => value, () => value);
  const { count } = useCart();
  useEffect(() => {
    if (state === null && count > 0) set('celebrate');
  }, [count, state]);
  return { state, finish: () => set('done') };
}
