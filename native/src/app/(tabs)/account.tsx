import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { biometricInfo, biometricsOn, disableBiometrics } from '@/lib/biometrics';
import * as WebBrowser from 'expo-web-browser';
import {
  Banknote, BarChart3, Bike, CalendarCheck, CalendarCog, ChevronRight, Compass, FileText, Info, ListChecks, LogOut, Package,
  Receipt, SearchCheck, Settings, ShieldCheck, Store, Trash2, Truck, UserPlus, Users, UserRound, Wallet, type LucideIcon, KeyRound, Fingerprint
} from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import { replayTour } from '@/components/QuickTour';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Card, Screen, Txt } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { useGet } from '@/lib/query';
import { knownAccounts } from '@/lib/known-accounts';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { naira } from '@/lib/theme';

type Item = { icon: LucideIcon; label: string; onPress: () => void; right?: ReactNode; danger?: boolean };
type Group = { label?: string; items: Item[] };

/**
 * The account menu, laid out like the website's: who you are, Profile and Wallet, then a section for each
 * kind of work you do (Vendor, Service business, Delivery, Branch, Admin), Sign out, and the legal pages.
 */
export default function Account() {
  const { user, has, signOut } = useSession();
  const [bio, setBio] = useState<string | null>(null);
  const [bioOn, setBioOn] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  useFocusEffect(useCallback(() => {
    if (!user) return;
    knownAccounts().then((all) => setHasPin(!!all.find((a) => a.email === user.email.toLowerCase())?.hasPin));
    biometricInfo().then((b) => setBio(b.available ? b.label.replace(/^./, (x) => x.toUpperCase()) : null));
    biometricsOn(user.email).then(setBioOn);
  }, [user]));
  const { c, side } = useSide();
  const approval = useGet<{ state: { tradingRoles: { role: string; mayTrade: boolean }[] } }>(['verification'], user && !has('admin') ? '/api/account/verification' : null);
  const wallet = useGet<{ wallet: { balance: number } }>(['wallet'], user && !has('admin') ? '/api/wallet' : null);
  if (!user) return <SignInPrompt title="Your account" body="Sign in to shop, book and run your business on Closebuy." />;

  const go = (path: string) => () => router.push(path as never);
  // Fingerprint / Face ID: turning it on goes through the PIN screen (it needs the PIN to save it).
  const toggleBio = () => {
    if (!bioOn) return router.push({ pathname: '/pin-setup', params: { mode: 'bio' } });
    Alert.alert(`Turn off ${bio} sign-in?`, 'You’ll sign in with your PIN instead.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Turn off', style: 'destructive', onPress: () => void disableBiometrics(user.email).then(() => setBioOn(false)) },
    ]);
  };
  const confirmSignOut = () => {
    if (Platform.OS === 'web') return void signOut();
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  };
  // The first screen lists every account used on this phone: pick one, or add another.
  const switchAccount = () => {
    const go2 = async () => {
      await signOut();
      router.replace('/welcome');
    };
    if (Platform.OS === 'web') return void go2();
    Alert.alert('Switch account?', `You’ll be signed out of ${user.email}, then you can pick or add another account.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Switch', onPress: () => void go2() },
    ]);
  };
  const open = (path: string) => () => WebBrowser.openBrowserAsync(`${API_URL}${path}`);

  const groups: Group[] = [
    {
      items: [
        { icon: UserRound, label: 'Profile', onPress: go('/profile') },
        ...(!has('admin') ? [{ icon: Wallet, label: 'Wallet', onPress: () => router.push('/wallet'), right: <Txt weight="800">{wallet.data ? naira(wallet.data.wallet.balance) : '…'}</Txt> }] : []),
      ],
    },
  ];
  // The same sections as the website's menu (useNavGroups in AppSidebar): admins get Admin only; otherwise each
  // business role you have gets its section (just its dashboard until that role is approved), and the ones you
  // don't have are offered under "Grow with Closebuy".
  const mayTrade = (role: string) => !!approval.data?.state.tradingRoles.find((r) => r.role === role)?.mayTrade;
  const branch = has('branch');
  if (has('admin')) {
    groups.push({
      label: 'Admin',
      items: [
        { icon: ShieldCheck, label: 'Admin Dashboard', onPress: go('/admin') },
        { icon: ShieldCheck, label: 'Verifications', onPress: go('/admin/verifications') },
        { icon: Receipt, label: 'Orders', onPress: go('/admin/orders') },
        { icon: CalendarCheck, label: 'Bookings', onPress: go('/admin/bookings') },
        { icon: Users, label: 'Users', onPress: go('/admin/users') },
        { icon: Banknote, label: 'Payouts', onPress: go('/admin/payouts') },
      ],
    });
  } else if (side === 'book') {
    if (has('provider')) {
      const items: Item[] = [
        { icon: Store, label: 'Business Dashboard', onPress: go('/pro') },
        { icon: CalendarCheck, label: 'Bookings', onPress: go('/pro/bookings') },
        { icon: Banknote, label: 'Earnings', onPress: go('/pro/earnings') },
        { icon: CalendarCog, label: 'Services & Portfolio', onPress: go('/pro/services') },
      ];
      groups.push({ label: 'Service business', items: mayTrade('provider') ? items : items.slice(0, 1) });
    } else if (!branch) {
      groups.push({ label: 'Grow with Closebuy', items: [{ icon: UserPlus, label: 'Offer your services', onPress: go('/register?kind=provider') }] });
    }
  } else {
    const isVendor = has('vendor');
    const isAgent = has('delivery_agent');
    if (isVendor) {
      const items: Item[] = [
        { icon: Store, label: 'Vendor Dashboard', onPress: go('/vendor') },
        { icon: ListChecks, label: 'Orders', onPress: go('/vendor/orders') },
        { icon: Settings, label: 'Manage Products', onPress: go('/vendor/products') },
      ];
      groups.push({ label: 'Vendor', items: mayTrade('vendor') ? items : items.slice(0, 1) });
    }
    if (isAgent) {
      const items: Item[] = [
        { icon: Truck, label: 'Agent Dashboard', onPress: go('/agent') },
        { icon: SearchCheck, label: 'Browse Errands', onPress: go('/agent/errands') },
      ];
      groups.push({ label: 'Delivery', items: mayTrade('delivery_agent') ? items : items.slice(0, 1) });
    }
    if (branch) {
      groups.push({
        label: 'Branch',
        items: [
          { icon: ListChecks, label: 'Orders', onPress: go('/vendor/orders?as=branch') },
          ...(!isVendor ? [{ icon: Package, label: 'Products', onPress: go('/vendor/products') }] : []),
          { icon: BarChart3, label: 'Sales', onPress: go('/vendor/sales?as=branch') },
        ],
      });
    }
    const grow: Item[] = [
      ...(!isVendor ? [{ icon: UserPlus, label: 'Become a Vendor', onPress: go('/register?kind=vendor') }] : []),
      ...(!isAgent ? [{ icon: Bike, label: 'Become an Agent', onPress: go('/register?kind=delivery_agent') }] : []),
    ];
    if (grow.length && !branch) groups.push({ label: 'Grow with Closebuy', items: grow });
  }
  if (!has('admin')) groups.push({ items: [{ icon: Compass, label: 'App tour', onPress: () => { router.navigate('/'); replayTour(); } }] });
  groups.push({
    label: 'Sign-in',
    items: [
      { icon: KeyRound, label: hasPin ? 'Change PIN' : 'Create sign-in PIN', onPress: go('/pin-setup') },
      ...(bio ? [{ icon: Fingerprint, label: bioOn ? `${bio} sign-in: on` : `Use ${bio} to sign in`, onPress: toggleBio }] : []),
    ],
  });
  groups.push({ items: [{ icon: Users, label: 'Switch account', onPress: switchAccount }, { icon: LogOut, label: 'Sign Out', onPress: confirmSignOut }] });

  const roleLabel = has('admin') ? 'Admin' : 'Customer';

  return (
    <Screen tabs>
      <Card style={{ paddingVertical: 0, paddingHorizontal: 0, overflow: 'hidden' }}>
        <View style={{ paddingHorizontal: 18, paddingVertical: 16 }}>
          <Txt size={18} weight="800" numberOfLines={1}>{user.email || user.name}</Txt>
          <Txt muted>{roleLabel}</Txt>
        </View>
        {groups.map((g, gi) => (
          <Fragment key={gi}>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <View style={{ paddingVertical: 6 }}>
              {g.label ? <Txt size={13} weight="600" muted style={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 2 }}>{g.label}</Txt> : null}
              {g.items.map((it) => (
                <Pressable
                  key={it.label}
                  accessibilityRole="button"
                  onPress={it.onPress}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: pressed ? c.soft : 'transparent' })}
                >
                  <it.icon color={it.danger ? c.danger : c.text} size={21} />
                  <Txt size={16} weight="500" color={it.danger ? c.danger : undefined} style={{ flex: 1 }}>{it.label}</Txt>
                  {it.right ?? null}
                </Pressable>
              ))}
            </View>
          </Fragment>
        ))}
      </Card>

      {/* The legal pages and account removal, below the menu. */}
      <Card style={{ marginTop: 14, paddingVertical: 4 }}>
        {[
          { icon: FileText, label: 'Privacy notice', onPress: open('/privacy') },
          { icon: FileText, label: 'Terms of use', onPress: open('/terms') },
          { icon: Info, label: 'About Closebuy', onPress: open('/about') },
        ].map((it) => (
          <Pressable key={it.label} accessibilityRole="button" onPress={it.onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
            <it.icon color={c.muted} size={19} />
            <Txt style={{ flex: 1 }}>{it.label}</Txt>
            <ChevronRight color={c.muted} size={18} />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={go('/delete-account')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
          <Trash2 color={c.danger} size={19} />
          <Txt color={c.danger} style={{ flex: 1 }}>Delete my account</Txt>
        </Pressable>
      </Card>
      <View style={{ height: 16 }} />
      <Txt center muted size={12}>Closebuy 1.0 · a product of Clearwright Technologies Limited</Txt>
    </Screen>
  );
}

