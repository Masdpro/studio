import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { SetupChecklist } from '@/components/SetupChecklist';
import { ACTIONS, setupPath, type Kind, type Setup, type StepId } from '@/lib/business-setup';
import { useGet } from '@/lib/query';
import { TourTarget } from './Spotlight';

/**
 * The setup steps on a business dashboard (the same ones as the guided setup after registering): ticked as
 * they're done, each tap goes to where it's done, gone once everything is.
 */
export function BusinessSetupCard({ kind, style, onStep }: { kind: Kind; style?: object; onStep?: Partial<Record<StepId, () => void>> }) {
  const q = useGet<{ setup: Setup }>(['business-setup', kind], setupPath(kind));
  useFocusEffect(useCallback(() => { q.refetch(); }, [q.refetch])); // eslint-disable-line react-hooks/exhaustive-deps
  const setup = q.data?.setup;
  if (!setup) return null;
  return (
    <TourTarget id="setup-card">
    <SetupChecklist
      side={kind === 'provider' ? 'book' : 'shop'}
      style={style}
      title={setup.title}
      subtitle={setup.intro}
      steps={setup.steps.map((s, i) => ({
        label: s.label,
        detail: s.id === 'approval' && s.waiting ? 'Your documents are in. We’re reviewing them, usually within a day.' : s.detail,
        done: s.done,
        main: i === 0,
        onPress: onStep?.[s.id] ?? (ACTIONS[s.id].href ? () => router.push(ACTIONS[s.id].href as never) : undefined),
      }))}
    />
    </TourTarget>
  );
}
