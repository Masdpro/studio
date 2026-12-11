'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { rules } from '@/lib/field-rules';
import { zRule } from '@/lib/form-rules';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LogIn, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { postLoginDestination } from '@/lib/post-login';
import { SocialButtons } from '@/components/auth/SocialButtons';

const loginSchema = z.object({
  email: zRule(rules.email),
  password: z.string().min(1, { message: 'Enter your password.' }),
  remember: z.boolean(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const verified = searchParams.get('verified');
  const reset = searchParams.get('reset');
  const changed = searchParams.get('changed');

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    // Check each entry as soon as the person leaves it.
    mode: 'onTouched',
    // Unticked until the person chooses to stay signed in.
    defaultValues: { email: '', password: '', remember: false },
  });

  async function onSubmit(data: LoginFormValues) {
    setError(null);
    setUnverifiedEmail(null);
    setIsLoading(true);
    try {
      await signIn(data.email, data.password, data.remember);
      const callbackUrl = searchParams.get('callbackUrl');
      const isSafeCallback = callbackUrl && callbackUrl.startsWith('/') && !callbackUrl.startsWith('//');
      router.push(isSafeCallback ? callbackUrl : await postLoginDestination());
      router.refresh();
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_SUSPENDED') {
        setError('This account has been suspended. Please contact Closebuy support.');
        return;
      }
      if (err instanceof Error && err.message === 'TOO_MANY_ATTEMPTS') {
        setError('Too many wrong attempts. Please wait 15 minutes, or reset your password.');
        return;
      }
      if (err instanceof Error && err.message === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(data.email);
        setError('Please confirm your email address before signing in.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <LogIn className="h-6 w-6 text-primary" />
          Sign In
        </CardTitle>
        <CardDescription>Sign in to your Closebuy account.</CardDescription>
      </CardHeader>
      <CardContent>
        {verified === '1' && (
          <Alert className="mb-4">
            <AlertDescription>Email confirmed. You can sign in now.</AlertDescription>
          </Alert>
        )}
        {(reset === '1' || changed === '1') && (
          <Alert className="mb-4">
            <AlertDescription>Password updated. Sign in with your new password.</AlertDescription>
          </Alert>
        )}
        {verified === '0' && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>That confirmation link is invalid or has expired. Sign in to get a new code.</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {error}
              {unverifiedEmail && (
                <>
                  {' '}
                  <Link href={`/auth/check-email?email=${encodeURIComponent(unverifiedEmail)}`} className="underline font-medium">
                    Enter my code
                  </Link>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
        <div className="mb-4">
          <SocialButtons
            onDone={async () => {
              const callbackUrl = searchParams.get('callbackUrl');
              const isSafeCallback = callbackUrl && callbackUrl.startsWith('/') && !callbackUrl.startsWith('//');
              router.push(isSafeCallback ? callbackUrl : await postLoginDestination());
              router.refresh();
            }}
          />
        </div>
        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="you@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>Password</FormLabel>
                    <Link href="/auth/forgot-password" className="text-xs text-primary underline">Forgot password?</Link>
                  </div>
                  <FormControl>
                    <Input type="password" placeholder="••••••••" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remember"
              render={({ field }) => (
                <FormItem className="flex items-start gap-3 space-y-0 rounded-md border p-3">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel className="font-medium">Keep me signed in for 30 days</FormLabel>
                    <p className="text-xs text-muted-foreground">
                      You won&apos;t need to enter your email and password on this device for 30 days. Don&apos;t tick this on a shared or public device.
                    </p>
                  </div>
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sign In
            </Button>
          </form>
        </Form>
      </CardContent>
      <CardFooter className="flex flex-col gap-2 text-sm text-muted-foreground">
        <p>
          Don&apos;t have an account?{' '}
          <Link href="/auth/register/customer" className="text-primary underline">
            Sign up
          </Link>
        </p>
        {process.env.NODE_ENV !== 'production' && (
          <p className="text-xs">
            Demo logins (password: password123): customer@closebuy.ng, vendor@closebuy.ng, agent@closebuy.ng, admin@closebuy.ng
          </p>
        )}
      </CardFooter>
    </Card>
  );
}
