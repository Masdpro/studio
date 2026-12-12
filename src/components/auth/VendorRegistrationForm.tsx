
'use client';

import { useMemo, useRef, useState } from 'react';
import { ShopPinPicker } from '@/components/vendor/ShopPinPicker';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { UserPlus, Loader2, AlertCircle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { Turnstile, useTurnstile } from '@/components/auth/Turnstile';
import { EmailCodeVerification } from '@/components/auth/CheckEmail';
import { DEFAULT_HOURS } from '@/lib/opening-hours';
import { DEFAULT_COUNTRY } from '@/lib/places';
import { ImageUploadField } from '@/components/admin/ImageUploadField';
import { CityInput, CountrySelect, OperatingHoursInput } from '@/components/forms/PlaceFields';
import { BusinessKindPicker } from '@/components/auth/BusinessKindPicker';

const vendorStatusOptions = ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] as const;

const vendorRegistrationSchema = z.object({
  businessName: zRule(rules.businessName),
  contactEmail: zRule(rules.email),
  // Required only for new logins (checked when the form is sent).
  password: z.string().optional(),
  phone: zRule(rules.phone),
  streetAddress: zRule(rules.streetAddress),
  city: zRule(rules.place),
  country: zRule(rules.place),
  imageUrl: z.string().optional(),
  externalStoreUrl: zRule(rules.optionalUrl).optional(),
  operatingHours: z.string().min(5, { message: "Choose the days and times you are open." }),
  status: z.enum(vendorStatusOptions, { required_error: "Please select a status." }),
  // Required: buyers near the shop see it first, and delivery is priced from here.
  pin: z.object({ lat: z.number(), lng: z.number() }).nullable().superRefine((p, ctx) => { if (!p) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Drop your shop pin on the map so buyers near you see you first.' }); }),
});

type VendorRegistrationFormValues = z.infer<typeof vendorRegistrationSchema>;

export function VendorRegistrationForm() {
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
  const formSchema = useMemo(() => vendorRegistrationSchema.extend({ password: zPasswordWhen(() => needsPassword.current) }), []);
  const form = useForm<VendorRegistrationFormValues>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: {
      businessName: '',
      contactEmail: '',
      password: '',
      phone: '',
      streetAddress: '',
      city: '',
      country: DEFAULT_COUNTRY,
      imageUrl: '',
      externalStoreUrl: '',
      operatingHours: DEFAULT_HOURS,
      status: 'Open',
      pin: null,
    },
  });

  async function onSubmit(data: VendorRegistrationFormValues) {
    setError(null);
    if (!user && (!data.password || data.password.length < 8)) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setIsLoading(true);
    try {
      const { password, contactEmail, pin, ...fields } = data;
      const vendorProfile = { ...fields, latitude: pin?.lat, longitude: pin?.lng };
      if (user) {
        const res = await fetch('/api/vendor/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactEmail, ...vendorProfile }) });
        if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not save your profile.');
        await refresh();
        toast({ title: 'Profile created', description: 'Opening your verification page. The first load can take a few seconds.' });
        setRedirecting(true);
        router.push('/vendor/dashboard?welcome=1');
        return;
      }
      const { devCode, emailVerified, addedToExisting } = await signUp(contactEmail, password ?? "", 'vendor', data.businessName, {
        phone: data.phone,
        turnstileToken: captcha.token,
        profile: { contactEmail, ...vendorProfile },
      });
      if (emailVerified) {
        // Existing, already-confirmed account: the new profile was added to it, so sign straight in.
        toast({ title: 'Added to your Closebuy account', description: 'Opening your verification page.' });
        setRedirecting(true);
        try {
          await signIn(contactEmail, password ?? "");
          router.push('/vendor/dashboard?welcome=1');
          router.refresh();
        } catch {
          router.push('/auth/login?callbackUrl=%2Fvendor%2Fdashboard%3Fwelcome%3D1');
        }
        return;
      }
      toast({
        title: addedToExisting ? 'Added to your Closebuy account' : 'Registration Submitted!',
        description: 'Enter the code we emailed you to continue to verification.',
      });
      setPending({ email: contactEmail, password: password ?? "", devCode });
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
            router.push('/vendor/dashboard?welcome=1');
            router.refresh();
          } catch {
            router.push('/auth/login?verified=1&callbackUrl=%2Fvendor%2Fdashboard%3Fwelcome%3D1');
          }
        }}
      />
    );
  }

  return (
    <Card className="w-full max-w-lg mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <UserPlus className="h-6 w-6 text-primary" />
          Vendor Registration
        </CardTitle>
        <CardDescription>Join Closebuy as a vendor and start selling your products.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-6"><BusinessKindPicker active="products" /></div>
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
          name="imageUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Storefront photo (optional)</FormLabel>
              <FormControl>
                <ImageUploadField value={field.value ?? ''} onChange={field.onChange} endpoint="/api/vendor/upload" />
              </FormControl>
              <FormDescription>A photo of your shop front. You can also add or change it later from your profile.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
              control={form.control}
              name="businessName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Business Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Your Business Name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contactEmail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact Email</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="contact@example.com" {...field} />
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
                    Already shop on Closebuy? Use the same email and password and we&apos;ll add your business to that account, so one login covers everything.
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
                    <Input placeholder="123 Main St" {...field} />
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
              name="pin"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormControl>
                    <ShopPinPicker
                      value={field.value ?? null}
                      onChange={(p) => { field.onChange(p); form.clearErrors('pin'); }}
                      address={[form.watch('streetAddress'), form.watch('city')].filter(Boolean).join(', ')}
                      onUseAddress={(a) => {
                        form.setValue('streetAddress', a.streetAddress, { shouldDirty: true, shouldValidate: true });
                        if (a.city) form.setValue('city', a.city, { shouldDirty: true, shouldValidate: true });
                      }}
                      error={fieldState.error?.message}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="operatingHours"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Operating Hours</FormLabel>
                  <FormControl>
                    <OperatingHoursInput value={field.value ?? ''} onChange={field.onChange} />
                  </FormControl>
                  <FormDescription>
                    Tap a preset, then adjust the days and times if you need to.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current Status</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select your current status" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {vendorStatusOptions.map(option => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!user && <Turnstile key={captcha.widgetKey} {...captcha.widgetProps} />}
            <Button type="submit" className="w-full bg-primary hover:bg-primary/90" disabled={isLoading || redirecting || (!user && captcha.waiting)}>
              {(isLoading || redirecting) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Register
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
