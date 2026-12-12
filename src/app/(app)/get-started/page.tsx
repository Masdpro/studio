'use client';

import Link from 'next/link';
import { Bike, CalendarCheck, ChevronRight, ShoppingBag, Store } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const CHOICES = [
  { href: '/shop', icon: ShoppingBag, title: 'Shop and book', body: 'Buy from shops near you and book trusted pros.', tint: 'bg-[#ff8f66]' },
  { href: '/auth/register/vendor', icon: Store, title: 'Sell my products', body: 'Open a store, upload your stock and get orders from people nearby.', tint: 'bg-teal-700' },
  { href: '/auth/register/provider', icon: CalendarCheck, title: 'Offer my services', body: 'Hair, nails, repairs, cleaning, events and more. Get booked and paid.', tint: 'bg-violet-600' },
  { href: '/auth/register/delivery-agent', icon: Bike, title: 'Deliver orders', body: 'Earn by picking up and delivering orders in your area.', tint: 'bg-blue-600' },
];

/** After sign-up on the website: what the new customer wants to do, leading to that setup. */
export default function GetStartedPage() {
  const { user } = useAuth();
  const first = user?.name?.split(' ')[0];
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-2xl font-bold">{first ? `Welcome, ${first}!` : 'Welcome to Closebuy!'}</h1>
      <p className="mb-6 mt-1 text-muted-foreground">How would you like to use Closebuy? You can always add more from your account later.</p>
      <div className="space-y-3">
        {CHOICES.map((c) => (
          <Link key={c.href} href={c.href} className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition hover:border-primary hover:bg-primary/5">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${c.tint}`}><c.icon className="h-6 w-6" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{c.title}</span>
              <span className="block text-sm text-muted-foreground">{c.body}</span>
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}
