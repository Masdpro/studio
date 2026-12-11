import { Check, ChevronRight, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Row, Txt } from '@/components/ui';
import { useColors } from '@/lib/side';
import { radius, type Side } from '@/lib/theme';

export type SetupStep = { label: string; detail?: string; done: boolean; onPress?: () => void; main?: boolean };

/**
 * "Get set up" steps on a new account or business: what's done is ticked, the next step is
 * highlighted, and tapping a step goes straight to where it's done. Hidden once every step is done.
 */
export function SetupChecklist({ side, title, subtitle, steps, style, onDismiss }: { side: Side; title: string; subtitle?: string; steps: SetupStep[]; style?: object; onDismiss?: () => void }) {
  const c = useColors(side);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <View style={[{ borderRadius: radius.lg, borderWidth: 1, borderColor: c.primary, backgroundColor: c.dark ? c.card : '#ffffff', padding: 14 }, style]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt side={side} weight="800" size={16}>{title}</Txt>
        <Row gap={10}>
          <Txt side={side} size={12} weight="700" color={c.primary}>{`${done} of ${steps.length} done`}</Txt>
          {onDismiss ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Hide" hitSlop={10} onPress={onDismiss}>
              <X size={16} color={c.muted} />
            </Pressable>
          ) : null}
        </Row>
      </Row>
      {subtitle ? <Txt side={side} size={13} muted style={{ marginTop: 2 }}>{subtitle}</Txt> : null}
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, marginTop: 10, overflow: 'hidden' }}>
        <View style={{ width: `${(done / steps.length) * 100}%`, height: 6, backgroundColor: c.primary }} />
      </View>
      <View style={{ marginTop: 6 }}>
        {steps.map((s, i) => {
          const isNext = i === next;
          return (
            <Pressable
              key={s.label}
              accessibilityRole="button"
              accessibilityState={{ checked: s.done }}
              disabled={s.done || !s.onPress}
              onPress={s.onPress}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: s.done ? c.success : isNext ? c.primary : 'transparent', borderWidth: s.done || isNext ? 0 : 1.5, borderColor: c.border }}>
                {s.done ? <Check size={15} color="#fff" strokeWidth={3} /> : <Txt side={side} size={12} weight="800" color={isNext ? c.onPrimary : c.muted}>{i + 1}</Txt>}
              </View>
              <View style={{ flex: 1 }}>
                <Txt side={side} weight={isNext ? '800' : '600'} color={s.done ? c.muted : c.text} style={s.done ? { textDecorationLine: 'line-through' } : undefined}>{s.label}</Txt>
                {s.detail && !s.done ? <Txt side={side} size={12} muted>{s.detail}</Txt> : null}
              </View>
              {!s.done && s.onPress ? <ChevronRight size={18} color={isNext ? c.primary : c.muted} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
