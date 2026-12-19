import { router } from 'expo-router';
import { ChevronLeft, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/lib/side';
import { font, type Side } from '@/lib/theme';
import { Row, Txt, tap } from './ui';
import { TourTarget } from './Spotlight';

export type Shortcut = { icon: LucideIcon; label: string; onPress: () => void; badge?: number };

/** A round button at the top of a dashboard (back on the left, the main action on the right). */
function RoundButton({ children, onPress, label, primary, side }: { children: ReactNode; onPress: () => void; label: string; primary?: boolean; side: Side }) {
  const c = useColors(side);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({
        width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
        backgroundColor: primary ? c.primary : c.dark ? c.card : '#ffffff',
        borderWidth: primary ? 0 : 1, borderColor: c.border, opacity: pressed ? 0.8 : 1,
        shadowColor: '#000', shadowOpacity: primary ? 0.18 : 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: primary ? 4 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

/**
 * The top of a business dashboard: a back button and a main action in round buttons, a big title, then
 * round shortcuts with labels under them (four to a row), like the phone's own apps.
 */
export function DashboardHeader({ side, title, subtitle, action, shortcuts }: { side: Side; title: string; subtitle?: string; action?: { icon: LucideIcon; label: string; onPress: () => void }; shortcuts: Shortcut[] }) {
  const c = useColors(side);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/account' as never));
  const Action = action?.icon;
  return (
    <View>
      <Row style={{ justifyContent: 'space-between' }}>
        <RoundButton side={side} label="Back" onPress={back}>
          <ChevronLeft color={c.text} size={24} />
        </RoundButton>
        {action && Action ? (
          <TourTarget id="dash-action">
            <RoundButton side={side} primary label={action.label} onPress={action.onPress}>
              <Action color={c.onPrimary} size={24} strokeWidth={2.4} />
            </RoundButton>
          </TourTarget>
        ) : null}
      </Row>
      <Txt side={side} size={34} weight="800" style={{ letterSpacing: -0.8, marginTop: 18 }} numberOfLines={1}>{title}</Txt>
      {subtitle ? <Txt side={side} size={14} muted style={{ marginTop: 2 }} numberOfLines={1}>{subtitle}</Txt> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 20, rowGap: 16 }}>
        {shortcuts.map((s) => {
          const Icon = s.icon;
          return (
            <TourTarget key={s.label} id={`dash-${s.label.toLowerCase().replace(/\s+/g, '-')}`} style={{ width: '25%' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.badge ? `${s.label}, ${s.badge} new` : s.label}
              onPress={() => { tap(); s.onPress(); }}
              style={({ pressed }) => ({ alignItems: 'center', gap: 7, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={{ width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: c.dark ? c.card : '#ffffff', borderWidth: 1, borderColor: c.border }}>
                <Icon color={c.text} size={24} />
                {s.badge ? (
                  <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.bg }}>
                    <Text style={{ color: c.onPrimary, fontSize: 10, ...font('800') }}>{s.badge > 99 ? '99+' : s.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Txt side={side} size={12} weight="600" color={c.muted} numberOfLines={1}>{s.label}</Txt>
            </Pressable>
            </TourTarget>
          );
        })}
      </View>
    </View>
  );
}
