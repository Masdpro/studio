
'use client';

import { useEffect, useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { Vendor } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { ImageUploadField } from '@/components/admin/ImageUploadField';
import { CityInput, CountrySelect, OperatingHoursInput } from '@/components/forms/PlaceFields';
import { DEFAULT_COUNTRY } from '@/lib/places';
import { ShopPinPicker } from '@/components/vendor/ShopPinPicker';
import { InfoTip } from '@/components/ui/info-tip';

const vendorStatusOptions = ['Open', 'Closed', 'Opening Soon', 'Temporarily Unavailable'] as const;

const vendorProfileSchema = z.object({
  businessName: zRule(rules.businessName),
  contactEmail: zRule(rules.email),
  phone: zRule(rules.phone),
  streetAddress: zRule(rules.streetAddress),
  city: zRule(rules.place),
  country: zRule(rules.place),
  bio: zRule(rules.maxLength(500, 'the description')).optional(),
  imageUrl: z.string().optional(),
  externalStoreUrl: zRule(rules.optionalUrl).optional(),
  operatingHours: z.string().min(5, { message: "Choose the days and times you are open." }).optional(),
  status: z.enum(vendorStatusOptions).optional(),
  // Where the shop is on the map: required, so buyers near you see you first and delivery is priced fairly.
  pin: z.object({ lat: z.number(), lng: z.number() }).nullable().superRefine((p, ctx) => { if (!p) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Drop your shop pin on the map so buyers near you see you first.' }); }),
});

type VendorProfileFormValues = z.infer<typeof vendorProfileSchema>;

interface VendorProfileFormProps {
  vendor?: Vendor; // Optional initial vendor data
  onSaved?: () => void; // Called after a successful save (e.g. to refetch)
}

function vendorToFormValues(vendor?: Vendor): VendorProfileFormValues {
  return {
    businessName: vendor?.businessName || '',
    contactEmail: vendor?.contactEmail || '',
    phone: vendor?.phone || '',
    streetAddress: vendor?.streetAddress || '',
    city: vendor?.city || '',
    country: vendor?.country || DEFAULT_COUNTRY,
    imageUrl: vendor?.imageUrl || '',
    bio: '', // Assuming bio is not part of initial Vendor type for simplicity
    externalStoreUrl: vendor?.externalStoreUrl || '',
    operatingHours: vendor?.operatingHours || '',
    status: vendor?.status || 'Open',
    pin: vendor?.latitude != null && vendor.longitude != null ? { lat: vendor.latitude, lng: vendor.longitude } : null,
  };
}

export function VendorProfileForm({ vendor, onSaved }: VendorProfileFormProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const form = useForm<VendorProfileFormValues>({
    resolver: zodResolver(vendorProfileSchema),
    mode: 'onTouched',
    defaultValues: vendorToFormValues(vendor),
  });

  // The vendor profile loads asynchronously (fetched from the API after
  // this form first mounts), so reset the form once real data arrives.
  useEffect(() => {
    form.reset(vendorToFormValues(vendor));
  }, [vendor, form]);

  async function onSubmit(data: VendorProfileFormValues) {
    setIsSaving(true);
    try {
      const { bio, pin, ...rest } = data;
      const vendorFields = { ...rest, latitude: pin?.lat ?? null, longitude: pin?.lng ?? null };
      const res = await fetch('/api/vendor/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vendorFields),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: 'Failed to save profile.' }));
        throw new Error(error ?? 'Failed to save profile.');
      }
      toast({
        title: 'Profile Updated!',
        description: 'Your vendor profile has been successfully updated.',
      });
      onSaved?.();
    } catch (err) {
      toast({
        title: 'Something went wrong',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="imageUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Storefront photo</FormLabel>
              <FormControl>
                <ImageUploadField value={field.value ?? ''} onChange={field.onChange} endpoint="/api/vendor/upload" emptyLabel="Upload" hint="A photo of your shop front. Customers see it at the top of your store page." />
              </FormControl>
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
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Phone Number</FormLabel>
              <FormControl>
                <Input type="tel" placeholder="123-456-7890" {...field} />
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
              <FormLabel className="flex items-center">Opening hours<InfoTip>Your shop's general opening hours, shown to customers. Whether you take orders on Closebuy is set by Store status below.</InfoTip></FormLabel>
              <FormControl>
                <OperatingHoursInput value={field.value ?? ''} onChange={field.onChange} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">Store status<InfoTip>Controls whether your store shows as open and can take orders on Closebuy.</InfoTip></FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select current status on Closebuy" />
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
        <FormField
          control={form.control}
          name="bio"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Business bio (optional)</FormLabel>
              <FormControl>
                <Textarea placeholder="Tell us a little about your business" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isSaving}>
          {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save Profile
        </Button>
      </form>
    </Form>
  );
}
