// src/app/(app)/vendor/dashboard/page.tsx
'use client';
import { BranchPurchases } from '@/components/vendor/BranchPurchases';
import { RestockAlert } from '@/components/vendor/RestockAlert';
import { ShopReviews } from '@/components/reviews/ShopReviews';
import { VendorAnalytics } from '@/components/vendor/VendorAnalytics';
import { StoreLinkCard } from '@/components/vendor/StoreLinkCard';
import { BusinessSetupGuide } from '@/components/business/BusinessSetupGuide';
import { useWelcome } from '@/hooks/use-welcome';
import { AccountVerification } from '@/components/account/AccountVerification';
import { useTradingStatus } from '@/hooks/use-trading-status';
import { hideWhileScrolling, useScrolling } from '@/components/layout/MobileBottomNav';
import { cn } from '@/lib/utils';

import { useState, useEffect, useCallback } from 'react';
import { BranchesManager } from '@/components/vendor/BranchesManager';
import { VendorProfileForm } from '@/components/vendor/VendorProfileForm';
import { ShopPinReminder } from '@/components/vendor/ShopPinReminder';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Settings, ClipboardList, Star, Loader2, MapPin, BarChart3 } from 'lucide-react';
import { OrderTrackingView } from '@/components/orders/OrderTrackingView';
import type { Order, Vendor } from '@/lib/types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/AuthContext';
import { InfoTip } from '@/components/ui/info-tip';
import { useLiveRefresh } from '@/hooks/use-live-refresh';

export default function VendorDashboardPage() {
  const { user, role, roles, loading: authLoading } = useAuth();
  const { mayTrade, loaded: tradingLoaded } = useTradingStatus('vendor');
  const welcome = useWelcome();
  const scrolling = useScrolling();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [tab, setTab] = useState('profile');
  // Links from notifications open a tab directly, e.g. /vendor/dashboard?tab=reviews.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && ['profile', 'branches', 'analytics', 'reviews'].includes(t)) setTab(t);
  }, []);
  const [displayedVendorOrders, setDisplayedVendorOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const loadDashboard = useCallback(async (quiet?: unknown) => {
    if (quiet !== true) setIsLoading(true);
    try {
      const [vendorRes, ordersRes] = await Promise.all([fetch('/api/vendor/profile'), fetch('/api/orders?as=vendor')]);
      if (vendorRes.ok) {
        const { vendor } = await vendorRes.json();
        setVendor(vendor);
      }
      if (ordersRes.ok) {
        const { orders } = await ordersRes.json();
        setDisplayedVendorOrders(
          orders
            .map((o: Order) => ({ ...o, createdAt: new Date(o.createdAt) }))
            .sort((a: Order, b: Order) => b.createdAt.getTime() - a.createdAt.getTime())
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);
  useLiveRefresh(loadDashboard);

  useEffect(() => {
    if (!authLoading && user && roles.includes('vendor')) {
      loadDashboard();
    } else if (!authLoading) {
      setIsLoading(false);
    }
  }, [authLoading, user, role, loadDashboard]);

  const updateOrder = useCallback(
    async (orderId: string, status: Order['status']) => {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, actingAs: 'vendor' }),
      });
      return res.ok;
    },
    []
  );

  const handleAttendToOrder = useCallback(
    async (orderId: string) => {
      const ok = await updateOrder(orderId, 'Processing');
      if (ok) {
        setDisplayedVendorOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: 'Processing' } : o)));
        toast({ title: 'Order Status Updated', description: `Order ${orderId} is now being processed.` });
      }
    },
    [toast, updateOrder]
  );

  const handleMarkAsReadyForPickup = useCallback(
    async (orderId: string) => {
      const order = displayedVendorOrders.find((o) => o.id === orderId);
      if (!order) return;
      const newStatus: Order['status'] = order.deliveryPreference === 'delivery' ? 'ReadyForPickup' : 'ReadyForCustomerPickup';
      const ok = await updateOrder(orderId, newStatus);
      if (ok) {
        setDisplayedVendorOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o)));
        const newStatusDescription = newStatus === 'ReadyForPickup' ? 'ready for delivery pickup' : 'ready for customer pickup';
        toast({ title: 'Order Ready!', description: `Order ${orderId} marked as ${newStatusDescription}.` });
      }
    },
    [displayedVendorOrders, toast, updateOrder]
  );

  if (authLoading || isLoading) {
    return (
      <div className="container mx-auto py-8 text-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
        <p className="mt-4 text-lg text-muted-foreground">Loading dashboard...</p>
      </div>
    );
  }

  if (!user || !roles.includes('vendor')) {
    return (
      <div className="container mx-auto py-8 text-center space-y-4">
        <p className="text-lg text-muted-foreground">Sign in with a vendor account to view your dashboard.</p>
        <Button asChild>
          <Link href="/auth/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  if (!tradingLoaded) return <div className="container mx-auto py-8 text-center text-muted-foreground">Loading…</div>;

  return (
    <div className="container mx-auto space-y-5 py-2 md:space-y-8 md:py-8">
      <div id="vendor-dashboard-top" className="scroll-mt-20">
        <h1 className="text-2xl font-bold md:text-3xl">{vendor?.businessName ?? 'Your shop'}</h1>
        <p className="text-sm text-muted-foreground">Your shop dashboard</p>
      </div>
      <BusinessSetupGuide kind="vendor" welcome={welcome} />
      {!mayTrade && <AccountVerification focus="vendor" />}
      <RestockAlert />
      {vendor && (vendor.latitude == null || vendor.longitude == null) && (
        <ShopPinReminder onOpen={() => { setTab('profile'); setTimeout(() => document.getElementById('shop-pin')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }} />
      )}
      {!vendor && (
        <Card className="border-dashed">
          <CardContent className="pt-6">
            <p className="text-muted-foreground">
              You haven&apos;t set up your vendor profile yet. Fill in the Profile tab below to get started.
            </p>
          </CardContent>
        </Card>
      )}
      <Tabs
        value={tab}
        className="w-full"
        onValueChange={(v) => {
          setTab(v);
          // On phones the tabs sit at the bottom of the screen: jump back to the top of the new section.
          if (window.matchMedia('(max-width: 639px)').matches) document.getElementById('vendor-dashboard-top')?.scrollIntoView({ block: 'start' });
        }}
      >
        {/* Phones: an app-style tab bar fixed to the bottom of the screen. */}
        <TabsList
          className={cn(
            hideWhileScrolling(scrolling),
            'fixed inset-x-3 z-40 grid h-auto grid-cols-4 rounded-[1.75rem] border border-white/40 bg-background/50 p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] backdrop-blur-xl backdrop-saturate-150 sm:hidden',
          )}
          style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
        >
          {[
            { value: 'profile', label: 'Profile', icon: Settings },
            { value: 'branches', label: 'Branches', icon: MapPin },
            { value: 'analytics', label: 'Analytics', icon: BarChart3 },
            { value: 'reviews', label: 'Reviews', icon: Star },
          ].map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="flex h-14 flex-col gap-0.5 rounded-[1.25rem] px-0 text-[11px] font-medium text-muted-foreground data-[state=active]:bg-primary/15 data-[state=active]:text-primary data-[state=active]:shadow-none"
            >
              <Icon className="h-5 w-5" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* Tablets and computers: tabs along the top. */}
        <TabsList className="mb-6 hidden w-full grid-cols-4 sm:grid">
          <TabsTrigger value="profile" className="flex items-center gap-2">
            <Settings className="h-5 w-5" /> Profile
          </TabsTrigger>
          <TabsTrigger value="branches" className="flex items-center gap-2">
            <MapPin className="h-5 w-5" /> Branches
          </TabsTrigger>
          <TabsTrigger value="analytics" className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" /> Analytics
          </TabsTrigger>
          <TabsTrigger value="reviews" className="flex items-center gap-2">
            <Star className="h-5 w-5" /> Reviews
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          {vendor && <StoreLinkCard slug={vendor.slug} onSaved={loadDashboard} />}
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl flex items-center gap-2">
                <Settings className="h-6 w-6 text-primary" />
                Shop profile
              <InfoTip>Keep your business information up to date.
                {vendor && (
                  <>
                    {' '}Your status on Closebuy for taking orders is: <span className="font-semibold">{vendor.status}</span>.
                    Your physical store hours are: <span className="whitespace-nowrap font-semibold">{vendor.operatingHours || 'Not set'}</span>.
                  </>
                )}</InfoTip></CardTitle>
            </CardHeader>
            <CardContent>
              <VendorProfileForm vendor={vendor ?? undefined} onSaved={loadDashboard} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="branches">
          <BranchesManager vendorName={vendor?.businessName} mainAddress={vendor ? `${vendor.streetAddress}, ${vendor.city}, ${vendor.country}` : undefined} />
        </TabsContent>

        

        <TabsContent value="analytics">
          <div className="space-y-6">
            <VendorAnalytics endpoint="/api/vendor/analytics" />
            <BranchPurchases />
          </div>
        </TabsContent>

        <TabsContent value="reviews">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl flex items-center gap-2">
                <Star className="h-6 w-6 text-primary" />
                Customer Reviews
              <InfoTip>See what customers are saying about your service.</InfoTip></CardTitle>
            </CardHeader>
            <CardContent>
              {vendor ? <ShopReviews vendorId={vendor.id} title="Latest reviews" emptyText="No reviews yet. Customers can review an order once they have received it." limit={50} /> : null}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
