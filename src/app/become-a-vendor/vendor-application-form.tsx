'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Building2, User, FileText, MapPin } from 'lucide-react';
import { useApplyVendor } from '@/hooks/use-vendor-apply';
import { Button } from '@/components/ui/button';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { NIGERIAN_STATES, applyPartnerSchema } from '@luvngift/shared';
import { toast } from 'sonner';

const NAME_RE = /^[a-zA-ZÀ-ÖØ-öø-ÿ'\-\s]+$/;

const schema = z.object({
  name: z.string().trim().min(2, 'Business name is required').max(100),
  firstName: z.string().trim().min(1, 'First name is required').max(50).regex(NAME_RE, 'Letters only'),
  lastName: z.string().trim().min(1, 'Last name is required').max(50).regex(NAME_RE, 'Letters only'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z.string().regex(/^\d{11}$/, 'Enter a valid 11-digit phone number'),
  address: z.string().trim().min(5, 'Business address is required').max(200),
  state: z.string().min(2, 'Please select a state'),
  // Format-checked by applyPartnerSchema (shared) before sending.
  cacNumber: z.string().trim().max(20).optional(),
  portfolioUrl: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
  agreedToTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the Vendor Agreement' }),
  }),
  // Honeypot — hidden; must stay empty.
  companyWebsite: z.string().max(0).optional(),
});

type FormValues = z.infer<typeof schema>;

/** Display 11 digits as 080-1234-5678 while keeping the raw value as digits. */
function formatPhone(digits: string): string {
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function SectionHeading({ icon: Icon, children }: { icon: typeof User; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 pb-1">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
        <Icon className="h-3.5 w-3.5 text-primary" />
      </span>
      <h3 className="text-sm font-semibold">{children}</h3>
    </div>
  );
}

export function VendorApplicationForm() {
  const [submitted, setSubmitted] = useState(false);
  const [coverage, setCoverage] = useState<string[]>([]);
  const [coverageError, setCoverageError] = useState<string | null>(null);
  const { mutateAsync, isPending } = useApplyVendor();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { companyWebsite: '' },
  });

  const toggleState = (state: string) =>
    setCoverage((c) => (c.includes(state) ? c.filter((s) => s !== state) : [...c, state]));

  const onSubmit = async (values: FormValues) => {
    if (!coverage.length) {
      setCoverageError('Choose at least one state you deliver to');
      return;
    }
    setCoverageError(null);
    const data = {
      name: values.name,
      contactName: `${values.firstName.trim()} ${values.lastName.trim()}`,
      email: values.email,
      phone: values.phone,
      address: values.address,
      state: values.state,
      cacNumber: values.cacNumber || undefined,
      portfolioUrl: values.portfolioUrl || undefined,
      notes: values.notes || undefined,
      coverage,
      agreedToTerms: true as const,
    };
    // The API validates with this exact schema: check before sending, so a gap
    // between this form and the API is a clear message here, not an opaque 400.
    const checked = applyPartnerSchema.safeParse(data);
    if (!checked.success) {
      toast.error(checked.error.errors[0]?.message ?? 'Please check the form');
      return;
    }
    try {
      await mutateAsync(checked.data);
      setSubmitted(true);
    } catch {
      // error toast handled in the hook
    }
  };

  if (submitted) {
    return (
      <Card className="w-full">
        <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <CheckCircle2 className="h-7 w-7 text-primary" />
          </div>
          <h2 className="text-xl font-bold">Application received!</h2>
          <p className="max-w-md text-muted-foreground">
            Thanks for your interest in partnering with Luvngift. Our team will review your application and get
            back to you, usually within 2–3 business days. If it looks like a fit, we will visit, talk it through
            with you, and ask you to make a sample hamper in our packaging.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardContent className="py-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
          {/* Business */}
          <div className="space-y-4">
            <SectionHeading icon={Building2}>Your business</SectionHeading>
            <FloatingInput id="name" label="Business name" error={errors.name?.message} {...register('name')} />

            <div className="grid gap-4 sm:grid-cols-2">
              <FloatingSelect id="state" label="State" error={errors.state?.message} {...register('state')}>
                <option value="">Select state</option>
                {NIGERIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </FloatingSelect>
              <FloatingInput
                id="cacNumber"
                label="CAC number (if registered)"
                hint="For example RC123456 or BN1234567."
                error={errors.cacNumber?.message}
                {...register('cacNumber')}
              />
            </div>

            <FloatingInput
              id="address"
              label="Business address"
              autoComplete="street-address"
              error={errors.address?.message}
              {...register('address')}
            />
          </div>

          {/* Contact */}
          <div className="space-y-4 border-t pt-6">
            <SectionHeading icon={User}>Contact details</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2">
              <FloatingInput
                id="firstName"
                label="First name"
                autoComplete="given-name"
                error={errors.firstName?.message}
                {...register('firstName')}
              />
              <FloatingInput
                id="lastName"
                label="Last name"
                autoComplete="family-name"
                error={errors.lastName?.message}
                {...register('lastName')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FloatingInput
                id="email"
                label="Email"
                type="email"
                autoComplete="email"
                error={errors.email?.message}
                {...register('email')}
              />
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <FloatingInput
                    id="phone"
                    label="Phone"
                    hint="Your Nigerian number, e.g. 080-1234-5678."
                    inputMode="numeric"
                    autoComplete="tel"
                    value={formatPhone(field.value ?? '')}
                    onBlur={field.onBlur}
                    onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    error={errors.phone?.message}
                  />
                )}
              />
            </div>
          </div>

          {/* About */}
          <div className="space-y-4 border-t pt-6">
            <SectionHeading icon={FileText}>About your business</SectionHeading>
            <div className="space-y-1">
              <FloatingInput
                id="portfolioUrl"
                label="Where can we see your hampers?"
                inputMode="url"
                error={errors.portfolioUrl?.message}
                {...register('portfolioUrl')}
              />
              {!errors.portfolioUrl && (
                <p className="text-xs text-muted-foreground">
                  Your Instagram, website or catalogue. Optional, but it helps us review faster.
                </p>
              )}
            </div>
            <FloatingTextarea
              id="notes"
              label="Tell us what you offer"
              rows={4}
              note="The hampers and gifts you make, how many orders a week you can take, how you deliver."
              error={errors.notes?.message}
              {...register('notes')}
            />
          </div>

          {/* Coverage */}
          <div className="space-y-4 border-t pt-6">
            <SectionHeading icon={MapPin}>Where you deliver</SectionHeading>
            <p className="text-sm text-muted-foreground">
              Choose every state you can deliver to. We send you orders for recipients in these states.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {NIGERIAN_STATES.map((state) => (
                <label key={state} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-input accent-primary"
                    checked={coverage.includes(state)}
                    onChange={() => toggleState(state)}
                  />
                  {state}
                </label>
              ))}
            </div>
            {coverageError && <p className="text-destructive text-xs">{coverageError}</p>}
          </div>

          {/* Honeypot — visually hidden, not announced to screen readers. */}
          <div aria-hidden="true" className="hidden">
            <label htmlFor="companyWebsite">Company website</label>
            <input id="companyWebsite" tabIndex={-1} autoComplete="off" {...register('companyWebsite')} />
          </div>

          <div className="space-y-3 border-t pt-6">
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                {...register('agreedToTerms')}
              />
              <span className="text-muted-foreground">
                I have read and agree to the{' '}
                <Link href="/vendor-agreement" target="_blank" className="font-medium text-foreground underline underline-offset-2">
                  Vendor Agreement
                </Link>
                , including how partners are paid.
              </span>
            </label>
            {errors.agreedToTerms && <p className="text-destructive text-xs">{errors.agreedToTerms.message}</p>}

            <Button type="submit" className="w-full" size="lg" disabled={isPending}>
              {isPending ? <><Spinner size="sm" className="mr-2" />Submitting...</> : 'Submit application'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
