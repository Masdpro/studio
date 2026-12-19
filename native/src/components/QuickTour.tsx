import AsyncStorage from '@react-native-async-storage/async-storage';
import { CircleHelp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { SpotlightTour, TourTarget, type TourStep } from '@/components/Spotlight';
import { useColors } from '@/lib/side';
import type { Side } from '@/lib/theme';

export type TourKind = 'customer' | 'vendor' | 'agent' | 'provider';

/**
 * What each business tour points at, one real part of the screen at a time (see Spotlight). Parts that
 * aren't on screen (a banner that's gone once you're approved, say) are skipped.
 */
const TOURS: Record<TourKind, { side: Side; done: string; steps: TourStep[] }> = {
  customer: { side: 'shop', done: 'Got it', steps: [] }, // Home has its own (see app/(tabs)/index.tsx)
  vendor: {
    side: 'shop',
    done: 'Start selling',
    steps: [
      { target: 'dash-action', title: 'Add products', body: 'Tap + to add a product with photos, price and stock. Quick add on the Products page lists many at once.' },
      { target: 'dash-orders', title: 'Orders', body: 'New orders land here. Accept, prepare, then mark Ready for a rider or Ready to collect. For pickups, ask for the customer’s 4-digit code.' },
      { target: 'dash-products', title: 'Products and stock', body: 'Change prices and stock, pause items, or mark them sold out.' },
      { target: 'dash-earnings', title: 'Earnings', body: 'Delivered and collected orders pay into your wallet. Withdraw to your bank from ₦1,000.' },
      { target: 'dash-store', title: 'Store details', body: 'Your address, shop pin and opening hours. Buyers near your pin see you first.' },
      { target: 'setup-card', title: 'Your setup steps', body: 'Work through these to get your store live. Each step opens the page where it’s done.' },
      { target: 'approval', title: 'Verification', body: 'Upload your ID or CAC documents here. You can list products now; buyers see them once you’re approved.' },
      { target: 'dash-how-it-works', title: 'See this again', body: 'Tap How it works any time to replay this tour.' },
    ],
  },
  agent: {
    side: 'shop',
    done: 'Start delivering',
    steps: [
      { target: 'approval', title: 'Verification', body: 'Upload your ID and take the quick live selfie. You can take jobs once our team approves you.' },
      { target: 'setup-card', title: 'Your setup steps', body: 'Work through these to get ready. Each step opens the page where it’s done.' },
      { target: 'agent-tabs', title: 'Your jobs', body: 'Available shows orders ready to collect: tap Take this delivery. My jobs has your active ones: use Directions, tap I’ve collected it, then enter the customer’s 4-digit code. Errands and Earnings are along the same row.' },
      { target: 'tour-help', title: 'See this again', body: 'Tap here any time to replay this tour.' },
    ],
  },
  provider: {
    side: 'book',
    done: 'Let’s go',
    steps: [
      { target: 'approval', title: 'Verification', body: 'Upload your ID and take the quick live selfie. You can add services now; customers see them once you’re approved.' },
      { target: 'setup-card', title: 'Your setup steps', body: 'Work through these to start taking bookings. Each step opens the page where it’s done.' },
      { target: 'pro-stats', title: 'Your numbers', body: 'Requests waiting for you, what you’ve earned and jobs done this month.' },
      { target: 'pro-bookings', title: 'Bookings', body: 'Accept requests within 4 hours, or turn on Instant booking. Enter the customer’s 4-digit code to finish a job.' },
      { target: 'pro-services', title: 'Services and photos', body: 'List each service with its price and how long it takes, and add photos of your work.' },
      { target: 'pro-hours', title: 'Opening hours', body: 'Set your hours and days off. Customers only see times you’re free.' },
      { target: 'pro-earnings', title: 'Earnings', body: 'Customers pay up front and Closebuy holds it until the job’s done. Withdraw to your bank from ₦1,000.' },
      { target: 'tour-help', title: 'See this again', body: 'Tap here any time to replay this tour.' },
    ],
  },
};

const doneKey = (kind: TourKind) => (kind === 'customer' ? 'closebuy-tour-done' : `closebuy-tour-done-${kind}`);

// Lets a screen replay a tour without a restart.
const listeners = new Map<TourKind, Set<() => void>>();
export function replayTour(kind: TourKind = 'customer') {
  AsyncStorage.removeItem(doneKey(kind)).catch(() => {});
  listeners.get(kind)?.forEach((l) => l());
}

/**
 * Whether a first-time tour is showing. `ready` turns true once we know, so other
 * first-launch prompts (like the location request) can wait until the tour is closed.
 */
export function useQuickTour(kind: TourKind = 'customer', enabled = true) {
  const [state, setState] = useState<{ ready: boolean; open: boolean }>({ ready: false, open: false });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    AsyncStorage.getItem(doneKey(kind))
      .then((v) => live && setState({ ready: true, open: !v }))
      .catch(() => live && setState({ ready: true, open: false }));
    const replay = () => setState({ ready: true, open: true });
    const set = listeners.get(kind) ?? new Set();
    set.add(replay);
    listeners.set(kind, set);
    return () => {
      live = false;
      set.delete(replay);
    };
  }, [kind, enabled]);
  const close = () => {
    AsyncStorage.setItem(doneKey(kind), '1').catch(() => {});
    setState({ ready: true, open: false });
  };
  return { ...state, close };
}

/**
 * The first-time tour of a business screen: dims the screen and lights up the real buttons one at a time
 * with a short note on each (no full-screen pages).
 */
export function QuickTour({ visible, onClose, kind = 'customer' }: { visible: boolean; onClose: () => void; kind?: TourKind }) {
  const t = TOURS[kind];
  return <SpotlightTour visible={visible && t.steps.length > 0} steps={t.steps} side={t.side} onClose={onClose} doneLabel={t.done} />;
}

/** A small "?" in a business screen's header that replays that screen's tour. */
export function TourButton({ kind }: { kind: TourKind }) {
  const c = useColors(TOURS[kind].side);
  return (
    <TourTarget id="tour-help">
      <Pressable accessibilityRole="button" accessibilityLabel="How this works" hitSlop={10} onPress={() => replayTour(kind)} style={{ padding: 4 }}>
        <CircleHelp color={c.text} size={22} />
      </Pressable>
    </TourTarget>
  );
}
