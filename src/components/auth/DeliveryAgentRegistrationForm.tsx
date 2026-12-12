
// src/components/auth/DeliveryAgentRegistrationForm.tsx
'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { rules } from '@/lib/field-rules';
import { zPasswordWhen, zRule } from '@/lib/form-rules';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { Bike, UserPlus, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Turnstile, useTurnstile } from '@/components/auth/Turnstile';
import { EmailCodeVerification } from '@/components/auth/CheckEmail';
import { DEFAULT_COUNTRY } from '@/lib/places';
import { CityInput, CountrySelect } from '@/components/forms/PlaceFields';

const deliveryAgentRegistrationSchema = z.object({
  name: zRule(rules.personName),
  email: zRule(rules.email),
  password: z.string().optional(),
  phone: zRule(rules.phone),
  streetAddress: zRule(rules.streetAddress),
  city: zRule(rules.place),
  country: zRule(rules.place),
  vehicleDetails: zRule(rules.maxLength(80, 'the vehicle details')).optional(),
});

type DeliveryAgentRegistrationFormValues = z.infer<typeof deliveryAgentRegistrationSchema>;

export function DeliveryAgentRegistrationForm() {
  const { toast } = useToast();
  const router = useRouter();
  const { signUp, signIn, user, refresh } = useAuth();
  const [pending, setPending] = useState<{ email: string; password: string; devCode?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const captcha = useTurnstile();
  const [redirecting, setRedirecting] = useState(false);

  // New logins need a password; someone already signed in is adding a business to their account.
  const needsPassword = useRef(!user);
  needsPassword.current = !user;
  const formSchema = useMemo(() => deliveryAgentRegistrationSchema.extend({ password: zPasswordWhen(() => needsPassword.current) }), []);
  const form = useForm<DeliveryAgentRegistrationFormValues>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      phone: '',
      streetAddress: '',
      city: '',
      country: DEFAULT_COUNTRY,
      vehicleDetails: '',
    },
  });

  async function onSubmit(data: DeliveryAgentRegistrationFormValues) {
    setError(null);
    if (!user && (!data.password || data.password.length < 8)) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setIsLoading(true);
    try {
      const { password, email, ...agentProfile } = data;
      if (user) {
        const res = await fetch('/api/delivery-agent/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, ...agentProfile }) });
        if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not save your profile.');
        await refresh();
        toast({ title: 'Profile created', description: 'Opening your verification page. The first load can take a few seconds.' });
        setRedirecting(true);
        router.push('/delivery-agent/dashboard?welcome=1');
        return;
      }
      const { devCode, emailVerified, addedToExisting } = await signUp(email, password ?? "", 'delivery_agent', data.name, {
        phone: data.phone,
        turnstileToken: captcha.token,
        profile: { email, ...agentProfile },
      });
      if (emailVerified) {
        // Existing, already-confirmed account: the new profile was added to it, so sign straight in.
        toast({ title: 'Added to your Closebuy account', description: 'Opening your verification page.' });
        setRedirecting(true);
        try {
          await signIn(email, password ?? "");
          router.push('/delivery-agent/dashboard?welcome=1');
          router.refresh();
        } catch {
          router.push('/auth/login?callbackUrl=%2Fdelivery-agent%2Fdashboard%3Fwelcome%3D1');
        }
        return;
      }
      toast({
        title: addedToExisting ? 'Added to your Closebuy account' : 'Registration Submitted!',
        description: 'Enter the code we emailed you to continue to verification.',
      });
      setPending({ email: email, password: password ?? "", devCode });
      window.scrollTo({ top: 0 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      setError(msg);
      toast({ variant: 'destructive', title: 'Could not register', description: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      captcha.reset();
      setIsLoading(false);
    }
  }

  if (pending) {
    return (
      <EmailCodeVerification
        initialEmail={pending.email}
        devCode={pending.devCode}
        onVerified={async () => {
          try {
            await signIn(pending.email, pending.password);
            router.push('/delivery-agent/dashboard?welcome=1');
            router.refresh();
          } catch {
            router.push('/auth/login?verified=1&callbackUrl=%2Fdelivery-agent%2Fdashboard%3Fwelcome%3D1');
          }
        }}
      />
    );
  }

  return (
    <Card className="w-full max-w-lg mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Bike className="h-6 w-6 text-primary" />
          Become a rider
        </CardTitle>
        <CardDescription>Sign up to start delivering with Closebuy.</CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {error}
              {/reset your password/.test(error) && (
                <>
                  {' '}
                  <Link href="/auth/forgot-password" className="font-medium underline">Reset password</Link>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input placeholder="John Doe" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email Address</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="agent@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!user && (
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="At least 8 characters" autoComplete="current-password" {...field} />
                  </FormControl>
                  <FormDescription>
                    Already shop on Closebuy? Use the same email and password and we&apos;ll add your agent profile to that account, so one login covers everything.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            )}
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number</FormLabel>
                  <FormControl>
                    <Input type="tel" placeholder="08012345678" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="streetAddress"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Street Address</FormLabel>
                  <FormControl>
                    <Input placeholder="123 Rider St" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>City</FormLabel>
                  <FormControl>
                    <CityInput country={form.watch('country')} value={field.value ?? ''} onValueChange={field.onChange} onBlur={field.onBlur} name={field.name} ref={field.ref} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="country"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Country</FormLabel>
                  <FormControl>
                    <CountrySelect value={field.value ?? ''} onValueChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="vehicleDetails"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vehicle Details (Optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="E.g., Motorcycle - Honda Wave, Plate: ABC 123" {...field} />
                  </FormControl>
                  <FormDescription>
                    Let us know what vehicle you'll be using for deliveries.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!user && <Turnstile key={captcha.widgetKey} {...captcha.widgetProps} />}
            <Button type="submit" className="w-full bg-primary hover:bg-primary/90" disabled={isLoading || redirecting || (!user && captcha.waiting)}>
              {(isLoading || redirecting) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Register as Delivery Agent
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
