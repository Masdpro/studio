import { BadgeCheck, Banknote, Bike, Clock, IdCard, MapPin, PackagePlus, Scissors, type LucideIcon } from 'lucide-react-native';

export type Kind = 'vendor' | 'provider' | 'delivery_agent';
export type StepId = 'inventory' | 'pin' | 'service' | 'hours' | 'verify' | 'approval' | 'bank' | 'first_delivery';
export type Step = { id: StepId; label: string; detail: string; done: boolean; waiting?: boolean };
export type Setup = { kind: Kind; title: string; intro: string; steps: Step[]; done: number; complete: boolean };

export const DASHBOARD: Record<Kind, string> = { vendor: '/vendor', provider: '/pro', delivery_agent: '/agent' };

/** Where each step is done in the app, the button that takes you there, and its icon. */
export const ACTIONS: Record<StepId, { href?: string; button: string; icon: LucideIcon }> = {
  inventory: { href: '/vendor/quick-add', button: 'Upload my inventory', icon: PackagePlus },
  pin: { href: '/vendor/profile', button: 'Drop my shop pin', icon: MapPin },
  service: { href: '/pro/quick-add', button: 'Add my services', icon: Scissors },
  hours: { href: '/pro/hours', button: 'Set my hours', icon: Clock },
  verify: { href: '/verification', button: 'Verify my identity', icon: IdCard },
  approval: { button: 'Next step', icon: BadgeCheck },
  bank: { href: '/withdraw', button: 'Add my bank account', icon: Banknote },
  first_delivery: { href: '/agent', button: 'See deliveries near me', icon: Bike },
};

/** The API address of a business's setup steps. */
export const setupPath = (kind: Kind) => `/api/account/business-setup?kind=${kind}`;
