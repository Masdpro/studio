import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarClock, Check } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, ErrorNote, Loading, Txt } from '@/components/ui';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/side';
import { radius } from '@/lib/theme';

import { ACTIONS, DASHBOARD, setupPath, type Kind, type Setup, type Step, type StepId } from '@/lib/business-setup';

/**
 * The guided setup right after registering a store, a service business or as a delivery agent: one step at a
 * time, each with a button straight to where it's done. Coming back here ticks it off and moves to the next.
 * Steps can be skipped; the same list stays on the dashboard until everything is done.
 */
export default function BusinessSetup() {
  const { kind: raw } = useLocalSearchParams<{ kind?: string }>();
  const { user } = useSession();
  // Which business to set up: the one asked for, else the account's own (a store first). Never assume a
  // service business, or a new vendor could land on "Set up your service business".
  const roles = user?.roles ?? [];
  const kind: Kind =
    raw === 'vendor' || raw === 'delivery_agent' || raw === 'provider'
      ? raw
      : roles.includes('vendor') ? 'vendor' : roles.includes('delivery_agent') ? 'delivery_agent' : 'provider';
  const side = kind === 'provider' ? 'book' : 'shop';
  const c = useColors(side);
  const insets = useSafeAreaInsets();
  const q = useGet<{ setup: Setup }>(['business-setup', kind], setupPath(kind));
  const [skipped, setSkipped] = useState<StepId[]>([]);
  // Back from a step's page: check again what's done.
  useFocusEffect(useCallback(() => { q.refetch(); }, [q.refetch])); // eslint-disable-line react-hooks/exhaustive-deps
  const setup = q.data?.setup;
  const steps = setup?.steps ?? [];
  const current = steps.find((s) => !s.done && !skipped.includes(s.id));
  const index = current ? steps.indexOf(current) : steps.length;
  const toDashboard = () => router.replace(DASHBOARD[kind] as never);
  const skip = (id: StepId) => setSkipped((s) => [...s, id]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* This page uses its business's colours (dark for service businesses), so the clock and battery match. */}
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      {!setup ? (
        <View style={{ padding: 20 }}>
          {q.isLoading ? <Loading /> : null}
          <ErrorNote error={q.error} onRetry={q.refetch} />
          {q.error ? <Button side={side} kind="secondary" title="Go to my dashboard" onPress={toDashboard} style={{ marginTop: 12 }} /> : null}
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}>
            <Txt side={side} size={13} weight="700" color={c.primary}>{current ? `Step ${index + 1} of ${steps.length}` : 'All set'}</Txt>
            <Txt side={side} size={26} weight="800" style={{ marginTop: 4 }}>{setup.title}</Txt>
            <Txt side={side} muted style={{ marginTop: 6, lineHeight: 21 }}>{setup.intro}</Txt>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, marginTop: 14, overflow: 'hidden' }}>
              <View style={{ width: `${(setup.done / Math.max(steps.length, 1)) * 100}%`, height: 6, backgroundColor: c.primary }} />
            </View>

            {current ? (
              <CurrentStep step={current} kind={kind} onSkip={() => skip(current.id)} />
            ) : (
              <View style={{ marginTop: 18, padding: 18, borderRadius: radius.lg, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary }}>
                <CalendarClock color={c.primary} size={28} />
                <Txt side={side} size={18} weight="800" style={{ marginTop: 10 }}>{setup.complete ? 'You’re all set!' : 'That’s it for now'}</Txt>
                <Txt side={side} muted style={{ marginTop: 4, lineHeight: 20 }}>
                  {setup.complete
                    ? 'Everything is done. Your dashboard is where orders, bookings and earnings show up.'
                    : 'You can finish the steps you skipped any time from your dashboard.'}
                </Txt>
              </View>
            )}

            <Txt side={side} size={12} weight="700" muted style={{ marginTop: 22, marginBottom: 4 }}>ALL STEPS</Txt>
            {steps.map((s, i) => {
              const on = s === current;
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  disabled={s.done || !ACTIONS[s.id].href}
                  onPress={() => router.push(ACTIONS[s.id].href as never)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}
                >
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: s.done ? c.success : on ? c.primary : 'transparent', borderWidth: s.done || on ? 0 : 1.5, borderColor: c.border }}>
                    {s.done ? <Check size={14} color="#fff" strokeWidth={3} /> : <Txt side={side} size={11} weight="800" color={on ? c.onPrimary : c.muted}>{i + 1}</Txt>}
                  </View>
                  <Txt side={side} weight={on ? '800' : '500'} color={s.done ? c.muted : c.text} style={[{ flex: 1 }, s.done ? { textDecorationLine: 'line-through' } : null]}>{s.label}</Txt>
                  {!s.done && skipped.includes(s.id) ? <Txt side={side} size={12} muted>Skipped</Txt> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ paddingHorizontal: 20 }}>
            <Button side={side} kind={current ? 'ghost' : 'primary'} title={current ? 'I’ll finish later — go to my dashboard' : 'Go to my dashboard'} onPress={toDashboard} />
          </View>
        </>
      )}
    </View>
  );
}

function CurrentStep({ step, kind, onSkip }: { step: Step; kind: Kind; onSkip: () => void }) {
  const side = kind === 'provider' ? 'book' : 'shop';
  const c = useColors(side);
  const a = ACTIONS[step.id];
  const Icon = a.icon;
  const waiting = step.id === 'approval';
  return (
    <View style={{ marginTop: 18, padding: 18, borderRadius: radius.lg, backgroundColor: c.card, borderWidth: 2, borderColor: c.primary }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon color={c.primary} size={26} />
      </View>
      <Txt side={side} size={19} weight="800" style={{ marginTop: 12 }}>{step.label}</Txt>
      <Txt side={side} muted style={{ marginTop: 4, lineHeight: 20 }}>{step.detail}</Txt>
      {waiting && step.waiting ? <Txt side={side} size={13} style={{ marginTop: 8, lineHeight: 19 }}>Your documents are in. You can carry on with the other steps while we review them.</Txt> : null}
      {waiting && !step.waiting ? <Txt side={side} size={13} style={{ marginTop: 8, lineHeight: 19 }}>This starts once your identity documents are in.</Txt> : null}
      <Button side={side} title={a.button} style={{ marginTop: 16 }} onPress={() => (a.href ? router.push(a.href as never) : onSkip())} />
      {a.href ? <Button side={side} kind="ghost" title="Skip this step for now" style={{ marginTop: 6 }} onPress={onSkip} /> : null}
    </View>
  );
}
