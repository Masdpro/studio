'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Loader2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';

/**
 * Everyone starts as a customer. A business sign-up page shows its form only to someone signed in;
 * otherwise it asks them to create their Closebuy account first, then brings them back here.
 */
export function CustomerFirst({ what, children }: { what: string; children: ReactNode }) {
  const { user, loading } = useAuth();
  const here = usePathname() || '/';
  if (loading) return <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-primary" />;
  if (user) return <>{children}</>;
  const back = encodeURIComponent(here);
  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader className="text-center">
        <UserRound className="mx-auto mb-2 h-10 w-10 text-primary" />
        <CardTitle className="text-2xl">Start with your Closebuy account</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-center">
        <p className="text-muted-foreground">
          Everyone on Closebuy starts as a customer. Create your account (it takes a minute), and we&apos;ll bring you straight back here to add your {what}.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild><Link href={`/auth/register/customer?next=${back}`}>Create my account</Link></Button>
          <Button asChild variant="outline"><Link href={`/auth/login?callbackUrl=${back}`}>I already have an account</Link></Button>
        </div>
      </CardContent>
    </Card>
  );
}
