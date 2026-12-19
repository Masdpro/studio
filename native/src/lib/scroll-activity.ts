import { useEffect, useState } from 'react';

/**
 * Whether the person is scrolling right now (anywhere in the app). Lists call `noteScroll` as they move;
 * floating things like the chat button step aside meanwhile and come back shortly after it stops.
 */
let scrolling = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(on: boolean) => void>();
const emit = () => listeners.forEach((l) => l(scrolling));

export function noteScroll() {
  if (!scrolling) {
    scrolling = true;
    emit();
  }
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    scrolling = false;
    emit();
  }, 900);
}

export function useScrolling() {
  const [on, setOn] = useState(scrolling);
  useEffect(() => {
    listeners.add(setOn);
    return () => {
      listeners.delete(setOn);
    };
  }, []);
  return on;
}

/**
 * The scrolling screen on top, so the guided tour can bring a part of the screen that's further down into
 * view before pointing at it. Screens register as they mount; the newest one wins.
 */
type Scroller = { scrollBy: (dy: number) => void };
const scrollers: Scroller[] = [];
export function registerScroller(s: Scroller) {
  scrollers.push(s);
  return () => {
    const i = scrollers.lastIndexOf(s);
    if (i >= 0) scrollers.splice(i, 1);
  };
}
export function activeScroller(): Scroller | undefined {
  return scrollers[scrollers.length - 1];
}
