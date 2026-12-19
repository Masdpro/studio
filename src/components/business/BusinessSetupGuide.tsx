'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LIVE_EVENT } from '@/hooks/use-live-refresh';
import { Check, ChevronRight } from 'lucide-react';
import type { BusinessSetup, SetupStepId } from '@/lib/services/business-setup';

type Kind = BusinessSetup['kind'];

/** Where each setup step is done on the website, and the button for it. */
const LINKS: Record<SetupStepId, { href?: string; button: string }> = {
  inventory: { href: '/vendor/dashboard/products', button: 'Upload my inventory' },
  pin: { href: '/vendor/dashboard?tab=profile', button: 'Drop my shop pin' },
  service: { href: '/provider/services?quick=1', button: 'Add my services' },
  hours: { href: '/provider/services', button: 'Set my hours' },
  verify: { href: '/account/verification', button: 'Verify my identity' },
  approval: { button: '' },
  bank: { href: '/wallet', button: 'Add my bank account' },
  first_delivery: { href: '/delivery-agent/dashboard', button: 'See deliveries near me' },
};

/**
 * The guided setup on a business dashboard after registering: progress, the next step with a button straight
 * to where it's done, and every step ticked as it's finished. Gone once everything is done. `welcome` (just
 * registered) makes it the first thing on the page with a welcome line.
 */
export function BusinessSetupGuide({ kind, welcome }: { kind: Kind; welcome?: boolean }) {
  const [setup, setSetup] = useState<BusinessSetup | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch(`/api/account/business-setup?kind=${kind}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => live && d?.setup && setSetup(d.setup))
        .catch(() => {});
    load();
    // Back on this tab after doing a step elsewhere: tick it off.
    window.addEventListener('focus', load);
    window.addEventListener(LIVE_EVENT, load);
    return () => { live = false; window.removeEventListener('focus', load); window.removeEventListener(LIVE_EVENT, load); };
  }, [kind]);
  if (!setup || setup.complete) return null;
  const next = setup.steps.find((s) => !s.done && LINKS[s.id].href) ?? setup.steps.find((s) => !s.done);
  const pct = Math.round((setup.done / setup.steps.length) * 100);
  return (
    <section className="rounded-2xl border-2 border-primary bg-card p-5 shadow-sm">
      {welcome ? <p className="text-sm font-semibold text-primary">Welcome! Let’s get you set up.</p> : null}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{setup.title}</h2>
          <p className="text-sm text-muted-foreground">{setup.intro}</p>
        </div>
        <span className="shrink-0 text-sm font-semibold text-primary">{setup.done} of {setup.steps.length} done</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-2 bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-4 space-y-1">
        {setup.steps.map((s, i) => {
          const isNext = s === next;
          const link = LINKS[s.id];
          const body = (
            <>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${s.done ? 'bg-green-600 text-white' : isNext ? 'bg-primary text-primary-foreground' : 'border text-muted-foreground'}`}>
                {s.done ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className="flex-1">
                <span className={`block ${s.done ? 'text-muted-foreground line-through' : isNext ? 'font-bold' : 'font-medium'}`}>{s.label}</span>
                {!s.done ? <span className="block text-xs text-muted-foreground">{s.id === 'approval' && s.waiting ? 'Your documents are in. We’re reviewing them, usually within a day.' : s.detail}</span> : null}
              </span>
              {!s.done && link.href ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : null}
            </>
          );
          return (
            <li key={s.id}>
              {!s.done && link.href ? (
                <Link href={link.href} className={`flex items-center gap-3 rounded-xl p-2 transition hover:bg-muted ${isNext ? 'bg-primary/5' : ''}`}>{body}</Link>
              ) : (
                <div className="flex items-center gap-3 p-2">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      {next && LINKS[next.id].href ? (
        <Link href={LINKS[next.id].href!} className="mt-4 inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary/90 sm:w-auto">
          Next: {LINKS[next.id].button}
        </Link>
      ) : null}
    </section>
  );
}
