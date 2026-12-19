import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

type RNView = { measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void };
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Row, Txt } from '@/components/ui';
import { useColors } from '@/lib/side';
import { activeScroller } from '@/lib/scroll-activity';
import { font, radius, type Side } from '@/lib/theme';

/**
 * A guided tour that dims the screen and lights up the real buttons one at a time, with a short note on
 * what each does. Screens mark the parts the tour points at with <TourTarget id="…">.
 */

type Rect = { x: number; y: number; width: number; height: number };

const targets = new Map<string, RNView>();

/** Marks a part of the screen the tour can point at. Renders its children unchanged. */
export function TourTarget({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ref = useRef<RNView>(null);
  useEffect(() => {
    const v = ref.current;
    if (v) targets.set(id, v);
    return () => {
      if (targets.get(id) === v) targets.delete(id);
    };
  }, [id]);
  return (
    <View ref={ref as never} collapsable={false} style={style}>
      {children}
    </View>
  );
}

function measure(id: string): Promise<Rect | null> {
  const v = targets.get(id);
  if (!v) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      v.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
    } catch {
      resolve(null);
    }
  });
}

/**
 * Waits (briefly) for a part of the screen to appear, e.g. while the shop list loads. A part that's further
 * down the screen is scrolled into view first; one that still can't be fully shown is skipped.
 */
async function find(id: string, screenH: number, tries = 8): Promise<Rect | null> {
  let scrolled = 0;
  let lastY: number | null = null;
  for (let n = 0; n < tries; n++) {
    const r = await measure(id);
    // Scrolling didn't move it (it's in a fixed bar, like the tabs): use it where it is.
    if (r && lastY !== null && Math.abs(r.y - lastY) < 2 && r.y >= 0 && r.y + r.height <= screenH) return r;
    if (r && r.y >= 0 && r.y + r.height <= screenH - 110) return r;
    // Above or below what's showing: scroll it into view (at most a few times).
    if (r && (r.y < 0 || r.y + r.height > screenH - 110) && r.height < screenH * 0.7 && scrolled < 3) {
      const s = activeScroller();
      if (s) {
        scrolled++;
        lastY = r.y;
        // Bring it to about a third of the way down, leaving room for the note under it.
        s.scrollBy(r.y - screenH * 0.28);
        await new Promise((ok) => setTimeout(ok, 350));
        continue;
      }
    }
    if (r && r.y >= 0 && r.y + r.height <= screenH) return r;
    await new Promise((ok) => setTimeout(ok, 250));
  }
  return null;
}

export type TourStep = {
  /** Which <TourTarget> to light up; leave out for a note in the middle of the screen. */
  target?: string;
  title: string;
  body: string;
};

const PAD = 8; // space between the highlighted part and the edge of the light

/** The dimmed screen with a rounded hole over `hole`. */
function Dim({ hole, w, h }: { hole: Rect | null; w: number; h: number }) {
  let d = `M0 0H${w}V${h}H0Z`;
  if (hole) {
    const x = hole.x - PAD, y = hole.y - PAD, hw = hole.width + PAD * 2, hh = hole.height + PAD * 2;
    const r = Math.min(18, hw / 2, hh / 2);
    d += ` M${x + r} ${y}H${x + hw - r}A${r} ${r} 0 0 1 ${x + hw} ${y + r}V${y + hh - r}A${r} ${r} 0 0 1 ${x + hw - r} ${y + hh}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + hh - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }
  return (
    <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Path d={d} fill="rgba(10,10,10,0.72)" fillRule="evenodd" />
    </Svg>
  );
}

export function SpotlightTour({ visible, steps, side = 'shop', onClose, doneLabel = 'Got it' }: { visible: boolean; steps: TourStep[]; side?: Side; onClose: () => void; doneLabel?: string }) {
  const c = useColors(side);
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [hole, setHole] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const [cardH, setCardH] = useState(0);
  const dir = useRef(1); // which way we're moving, to skip steps whose button isn't on screen

  useEffect(() => {
    if (visible) {
      dir.current = 1;
      setI(0);
    }
  }, [visible]);

  const step = steps[i];
  useEffect(() => {
    if (!visible || !step) return;
    let live = true;
    setReady(false);
    (async () => {
      if (!step.target) {
        if (live) { setHole(null); setReady(true); }
        return;
      }
      const r = await find(step.target, H);
      if (!live) return;
      if (!r) {
        // Not on screen (e.g. no items yet): move on.
        const next = i + dir.current;
        if (next < 0 || next >= steps.length) onClose();
        else setI(next);
        return;
      }
      setHole(r);
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [visible, i, step, steps.length, onClose, H]);

  if (!visible || !step) return null;
  const last = i === steps.length - 1;
  const go = (n: number) => {
    dir.current = n > i ? 1 : -1;
    setI(n);
  };
  const next = () => (last ? onClose() : go(i + 1));

  // The note sits below the lit part when there's room, otherwise above it; centred when nothing is lit.
  const cardW = Math.min(W - 32, 380);
  const left = (W - cardW) / 2;
  let top = (H - cardH) / 2;
  let arrow: { x: number; up: boolean } | null = null;
  if (hole) {
    const below = hole.y + hole.height + PAD + 14;
    const above = hole.y - PAD - 14 - cardH;
    const fitsBelow = below + cardH < H - insets.bottom - 12;
    top = fitsBelow ? below : Math.max(insets.top + 12, above);
    const ax = Math.max(left + 22, Math.min(left + cardW - 22, hole.x + hole.width / 2));
    arrow = { x: ax, up: fitsBelow };
  }
  const cardBg = c.dark ? c.card : '#ffffff';

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Dim hole={ready ? hole : null} w={W} h={H} />
        {/* Tapping anywhere moves on, so nothing behind the tour gets pressed by mistake. */}
        <Pressable accessibilityLabel="Next tip" style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} onPress={next} />
        {ready && hole ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: hole.x - PAD, top: hole.y - PAD, width: hole.width + PAD * 2, height: hole.height + PAD * 2, borderRadius: 18, borderWidth: 2, borderColor: c.primary }} />
        ) : null}
        {ready && arrow ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', left: arrow.x - 8, top: arrow.up ? top - 7 : top + cardH - 9, width: 16, height: 16, backgroundColor: cardBg, transform: [{ rotate: '45deg' }], borderRadius: 3 }}
          />
        ) : null}
        <View
          onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
          style={{ position: 'absolute', left, top, width: cardW, opacity: ready && cardH ? 1 : 0, backgroundColor: cardBg, borderRadius: radius.lg, padding: 18, gap: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt side={side} size={12} weight="700" color={c.primary}>{`${i + 1} of ${steps.length}`}</Txt>
            {!last ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Skip the tour" hitSlop={10} onPress={onClose}>
                <Txt side={side} size={13} weight="600" muted>Skip tour</Txt>
              </Pressable>
            ) : null}
          </Row>
          <Txt side={side} size={19} weight="800" style={{ letterSpacing: -0.3 }}>{step.title}</Txt>
          <Txt side={side} size={15} color={c.muted} style={{ lineHeight: 21 }}>{step.body}</Txt>
          <Row style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <Row gap={8}>
              {i > 0 ? (
                <Pressable accessibilityRole="button" onPress={() => go(i - 1)} style={{ height: 38, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border }}>
                  <Txt side={side} size={14} weight="600">Back</Txt>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={next} style={{ height: 38, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary }}>
                <Txt side={side} size={14} color={c.onPrimary} style={font('700')}>{last ? doneLabel : 'Next'}</Txt>
              </Pressable>
            </Row>
          </Row>
        </View>
      </View>
    </Modal>
  );
}
