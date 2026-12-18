'use client';
import { useTradingStatus } from '@/hooks/use-trading-status';


import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { sideForPath, type Side } from '@/lib/side';
import { useAuth } from '@/context/AuthContext';
import Image from 'next/image';
import { SideToggle } from '@/components/services-ui/ServicesChrome';
import { Activity, Home, ListChecks, UserPlus, Truck, Settings, Store, Bike, SearchCheck, ShoppingBasket, ClipboardList, ShieldCheck, MapPin, ShoppingBag, Receipt, Users, Banknote, CalendarCheck, CalendarCog, Headset } from 'lucide-react';
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarSeparator,
  SidebarGroup,
  SidebarGroupLabel,
  useSidebar,
} from '@/components/ui/sidebar';

const customerNavItems = [
  { href: '/shop', label: 'Home', icon: Home, tooltip: "Browse Products" },
  { href: '/orders', label: 'My Orders', icon: ListChecks, tooltip: "Track Your Orders" },
];

// The services side has its own menu: booking services, never products.
const serviceCustomerItems = [
  { href: '/services', label: 'Home', icon: Home, tooltip: 'Browse services' },
  { href: '/bookings', label: 'My Bookings', icon: CalendarCheck, tooltip: "Services you've booked" },
];
const providerItems = [
  { href: '/provider/dashboard', label: 'Business Dashboard', icon: Store, tooltip: 'Your service business' },
  { href: '/provider/bookings', label: 'Bookings', icon: CalendarCheck, tooltip: 'Bookings from your customers' },
  { href: '/provider/earnings', label: 'Earnings', icon: Banknote, tooltip: 'What you\'ve earned, per day and per service' },
  { href: '/provider/services', label: 'Services & Portfolio', icon: CalendarCog, tooltip: 'Services, photos of past work, and your hours' },
];
const serviceGrowItems = [
  { href: '/auth/register/provider', label: 'Offer your services', icon: UserPlus, tooltip: 'Register your service business' },
];

const customerErrandItems = [
  { href: '/errands', label: 'Errands', icon: ClipboardList, tooltip: "Request and track errands" },
];

const becomeItems = [
  { href: '/auth/register/vendor', label: 'Become a Vendor', icon: UserPlus, tooltip: "Register as a Vendor" },
  { href: '/auth/register/delivery-agent', label: 'Become an Agent', icon: Bike, tooltip: "Register as a Delivery Agent" },
];

const branchItems = [
  { href: '/branch', label: 'Branch Dashboard', icon: Store, tooltip: "Your branch analytics" },
  { href: '/branch/orders', label: 'Orders', icon: ListChecks, tooltip: "Orders for your branch" },
  { href: '/branch/products', label: 'Products', icon: Settings, tooltip: "Products sold only at your branch" },
];

const vendorItems = [
  { href: '/vendor/dashboard', label: 'Vendor Dashboard', icon: Store, tooltip: "Manage Your Store" },
  { href: '/vendor/orders', label: 'Orders', icon: ListChecks, tooltip: "Manage Customer Orders" },
  { href: '/vendor/dashboard/products', label: 'Manage Products', icon: Settings, tooltip: "Add/Edit Products" },
];

const deliveryAgentItems = [
  { href: '/delivery-agent/dashboard', label: 'Agent Dashboard', icon: Truck, tooltip: "Delivery Agent Dashboard"},
  { href: '/delivery-agent/errands/browse', label: 'Browse Errands', icon: SearchCheck, tooltip: "Find Errands to Quote"},
];

const adminItems = [
  { href: '/admin', label: 'Admin Dashboard', icon: ShieldCheck, tooltip: "Admin Dashboard" },
  { href: '/admin/markets', label: 'Markets', icon: MapPin, tooltip: "Manage Markets" },
  { href: '/admin/vendors', label: 'Vendors', icon: Store, tooltip: "Manage Vendors" },
  { href: '/admin/products', label: 'Products', icon: ShoppingBag, tooltip: "Manage Products" },
  { href: '/admin/agents', label: 'Agents', icon: Bike, tooltip: "Manage Delivery Agents" },
  { href: '/admin/verifications', label: 'Verifications', icon: ShieldCheck, tooltip: "Review vendor and agent verifications" },
  { href: '/admin/support', label: 'Support inbox', icon: Headset, tooltip: "Customers who asked for a person in Help & support" },
  { href: '/admin/orders', label: 'Orders', icon: Receipt, tooltip: "All orders and refunds" },
  { href: '/admin/bookings', label: 'Bookings', icon: CalendarCheck, tooltip: "Service bookings to settle" },
  { href: '/admin/users', label: 'Users', icon: Users, tooltip: "Look up and suspend accounts" },
  { href: '/admin/payouts', label: 'Payouts', icon: Banknote, tooltip: "Vendor and agent withdrawals" },
  { href: '/admin/system', label: 'System health', icon: Activity, tooltip: "Is everything working? Recent problems" },
];

export type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; tooltip: string };
export type NavGroup = { label: string; items: NavItem[] };

function Group({ label, items }: { label: string; items: NavItem[] }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      {items.map((item) => (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton asChild tooltip={item.tooltip}>
            <Link href={item.href}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarGroup>
  );
}

const customerGroup = { label: 'Customer', items: [...customerNavItems, ...customerErrandItems] };

/** The menu sections the signed-in person should see (shared by the desktop sidebar and the phone account menu). */
export function useNavGroups(): NavGroup[] {
  const { role, roles, loading } = useAuth();
  const side: Side = sideForPath(usePathname());
  // Each role is approved on its own, so each menu opens up when its own role is approved.
  const { state } = useTradingStatus();
  const roleMayTrade = (role: 'vendor' | 'delivery_agent' | 'provider') => !!state?.tradingRoles?.find((r) => r.role === role)?.mayTrade;
  // Products and services can be listed once the identity documents are in (customers see them after approval).
  const roleMayList = (role: 'vendor' | 'provider') => roleMayTrade(role) || !!state?.tradingRoles?.find((r) => r.role === role)?.documentsComplete;

  // Each role only sees its own menu. Customers (and visitors) also get the two ways to become a vendor or agent.
  let groups: NavGroup[] = [];
  if (!loading) {
    if (role === 'admin') {
      groups = [{ label: 'Admin', items: adminItems }];
    } else if (side === 'services') {
      const isProvider = roles.includes('provider');
      groups = [{ label: 'Customer', items: serviceCustomerItems }];
      if (isProvider) {
        const items = roleMayTrade('provider') ? providerItems : roleMayList('provider') ? providerItems.filter((i) => i.href === '/provider/dashboard' || i.href === '/provider/services') : providerItems.slice(0, 1);
        groups.push({ label: 'Service business', items });
      }
      else if (!roles.includes('branch')) groups.push({ label: 'Grow with Closebuy', items: serviceGrowItems });
    } else {
      const isVendor = roles.includes('vendor');
      const isAgent = roles.includes('delivery_agent');
      groups = [customerGroup];
      if (isVendor) {
        const items = roleMayTrade('vendor') ? vendorItems : roleMayList('vendor') ? vendorItems.filter((i) => i.href !== '/vendor/orders') : vendorItems.slice(0, 1);
        groups.push({ label: 'Vendor', items });
      }
      if (isAgent) groups.push({ label: 'Delivery', items: roleMayTrade('delivery_agent') ? deliveryAgentItems : deliveryAgentItems.slice(0, 1) });
      if (roles.includes('branch')) groups.push({ label: 'Branch', items: branchItems });
      const more = becomeItems.filter((i) => (i.href.includes('/vendor') ? !isVendor : !isAgent));
      if (more.length && !roles.includes('branch')) groups.push({ label: 'Grow with Closebuy', items: more });
    }
  }
  return groups;
}

export function AppSidebar() {
  const { role } = useAuth();
  const groups = useNavGroups();
  const { isMobile } = useSidebar();
  const side = sideForPath(usePathname());

  // Phones have no side menu: the bottom tab bar and the account menu cover navigation there.
  if (isMobile) return null;

  return (
    <Sidebar collapsible="icon" side="left" variant="sidebar">
      {/* Logo pinned to the top: only the menu below scrolls. */}
      <SidebarHeader className="h-16 shrink-0 justify-center border-b px-4">
        <Link href={role === 'admin' ? '/admin' : side === 'services' ? '/services' : '/shop'} className="flex items-center gap-2">
          <Image src="/logo-mark-orange.png" alt="" width={30} height={39} unoptimized className="block shrink-0" />
          <span className="text-xl font-bold text-primary group-data-[collapsible=icon]:hidden">Closebuy</span>
          <span className="sr-only">Closebuy home</span>
        </Link>
      </SidebarHeader>
      {/* Shop / Services toggle directly under the logo (hidden when the sidebar is collapsed to icons). */}
      {role !== 'admin' && (
        <div className="px-3 pt-3 group-data-[collapsible=icon]:hidden">
          <SideToggle active={side} className="w-full" />
        </div>
      )}
      <SidebarContent>
        <SidebarMenu>
          {groups.map((g, i) => (
            <div key={g.label}>
              {i > 0 && <SidebarSeparator />}
              <Group label={g.label} items={g.items} />
            </div>
          ))}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        {/* Footer content, e.g. settings or user profile */}
      </SidebarFooter>
    </Sidebar>
  );
}
