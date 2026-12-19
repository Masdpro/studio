'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Order } from '@/lib/types';
import { OrderTrackingView } from '@/components/orders/OrderTrackingView';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CustomerErrands } from '@/components/errands/CustomerErrands';
import { useLiveRefresh } from '@/hooks/use-live-refresh';

export default function CustomerOrdersPage() {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  // Shop orders and errands, like the app's Orders tab (?tab=errands opens errands).
  const [tab, setTab] = useState<'orders' | 'errands'>('orders');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'errands') setTab('errands');
  }, []);

  const fetchOrders = useCallback(async (quiet?: unknown) => {
    if (quiet !== true) setIsLoading(true);
    try {
      const res = await fetch('/api/orders');
      if (res.ok) {
        const { orders } = await res.json();
        setOrders(
          orders
            .map((o: Order) => ({ ...o, createdAt: new Date(o.createdAt) }))
            .sort((a: Order, b: Order) => b.createdAt.getTime() - a.createdAt.getTime())
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);
  useLiveRefresh(fetchOrders);

  useEffect(() => {
    if (!authLoading && user) {
      fetchOrders();
    } else if (!authLoading && !user) {
      setIsLoading(false);
    }
  }, [authLoading, user, fetchOrders]);

  const handleCancelOrder = useCallback(
    async (orderId: string) => {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Cancelled', actingAs: 'customer' }),
      });
      if (res.ok) {
        const { refunded } = (await res.json().catch(() => ({}))) as { refunded?: number };
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: 'Cancelled' } : o)));
        window.dispatchEvent(new Event('wallet:updated'));
        window.dispatchEvent(new Event('notifications:updated'));
        toast({
          title: 'Order Cancelled',
          description: refunded ? `₦${refunded.toLocaleString()} has been refunded to your wallet.` : 'Your order has been cancelled.',
        });
      } else {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        toast({ title: 'Could not cancel order', description: error, variant: 'destructive' });
      }
    },
    [toast]
  );

  if (authLoading || isLoading) {
    return (
      <div className="container mx-auto py-8 text-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
        <p className="mt-4 text-lg text-muted-foreground">Loading your orders...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto py-8 text-center space-y-4">
        <p className="text-lg text-muted-foreground">Sign in to see your orders.</p>
        <Button asChild>
          <Link href="/auth/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8">
      <Tabs value={tab} onValueChange={(v) => setTab(v as 'orders' | 'errands')}>
        <TabsList className="mb-4">
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="errands">Errands</TabsTrigger>
        </TabsList>
        <TabsContent value="orders">
          <OrderTrackingView
            orders={orders}
            title="My Orders"
            description="Track the status of your current and past orders."
            userRole="customer"
            onCancelOrder={handleCancelOrder}
          />
        </TabsContent>
        <TabsContent value="errands">
          <h2 className="mb-1 text-2xl font-bold">My Errands</h2>
          <CustomerErrands embedded />
        </TabsContent>
      </Tabs>
    </div>
  );
}
