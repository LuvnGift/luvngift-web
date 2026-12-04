'use client';

import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { type CustomOrderInput } from '@luvngift/shared';
import { useCreateCustomOrder } from '@/hooks/use-orders';
import { useAuthStore } from '@/store/auth.store';
import { useIsAdmin } from '@/hooks/use-is-admin';
import { useUserCurrency } from '@/hooks/use-exchange-rates';
import { useNeedsBilling } from '@/hooks/use-needs-billing';
import { BillingAddressForm } from '@/components/checkout/billing-address-form';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { AdminShoppingBlocked } from '@/components/layout/admin-preview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Check, ChevronRight, Gift, Sparkles, User, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { withRedirect } from '@/lib/auth-return';
import {
  clearPendingCheckout,
  markPendingCheckoutResumed,
  pendingCheckoutFor,
  savePendingCheckout,
} from '@/lib/pending-checkout';

const STEPS = [
  { id: 1, title: 'Occasion', icon: Sparkles },
  { id: 2, title: 'Recipient', icon: User },
  { id: 3, title: 'Gift details', icon: Gift },
  { id: 4, title: 'Review', icon: FileText },
];

const OCCASIONS = [
  'Birthday', 'Christmas', 'Easter', "Valentine's Day", 'Eid', "Mother's Day",
  "Father's Day", 'Wedding', 'Baby Shower', 'Graduation', 'Anniversary', 'Other',
];

const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue',
  'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT',
  'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi',
  'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo',
  'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
];

const RETURN_PATH = '/custom';

// Letters (incl. accented), spaces, hyphens, apostrophes — matches the shared name rules.
const NAME_RE = /^[a-zA-ZÀ-ÖØ-öø-ÿ'\-\s]+$/;

// Local form schema. Names + address are split for better UX/validation, then
// concatenated to the API's recipientName / deliveryCity (no schema/DB change).
const customFormSchema = z.object({
  occasionType: z.string().min(1, 'Please choose an occasion to continue.'),
  preferredDate: z.string().optional(),
  firstName: z.string().trim().min(1, 'First name is required').max(50).regex(NAME_RE, 'Letters only'),
  lastName: z.string().trim().min(1, 'Last name is required').max(50).regex(NAME_RE, 'Letters only'),
  recipientPhone: z.string().regex(/^\d{11}$/, 'Enter a valid 11-digit Nigerian phone number'),
  street: z
    .string()
    .trim()
    .min(5, 'Street address is required')
    .max(200)
    .regex(/^[a-zA-ZÀ-ÖØ-öø-ÿ0-9\s,.'#\-/]+$/, 'Street address contains invalid characters'),
  city: z
    .string()
    .trim()
    .min(2, 'City / area is required')
    .max(100)
    .regex(/^[a-zA-ZÀ-ÖØ-öø-ÿ0-9'\-\s.]+$/, 'City contains invalid characters'),
  state: z.string().min(2, 'Please select a state'),
  giftType: z.enum(['PHYSICAL', 'EXPERIENCE']),
  description: z.string().trim().min(10, 'Please provide at least 10 characters').max(1000),
  estimatedBudget: z
    .string()
    .optional()
    .refine((v) => !v || Number(v) > 0, 'Enter a valid amount'),
  personalMessage: z.string().max(500, 'Message must be at most 500 characters').optional(),
  specialInstructions: z.string().max(500, 'Instructions must be at most 500 characters').optional(),
});

type CustomFormValues = z.infer<typeof customFormSchema>;

const EMPTY_FORM: CustomFormValues = {
  occasionType: '',
  preferredDate: undefined,
  firstName: '',
  lastName: '',
  recipientPhone: '',
  street: '',
  city: '',
  state: '',
  giftType: 'PHYSICAL',
  description: '',
  estimatedBudget: '',
  personalMessage: '',
  specialInstructions: '',
};

/** Display 11 digits as 080-1234-5678 while keeping the raw value as digits. */
function formatPhone(digits: string): string {
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export default function CustomGiftPage() {
  const [step, setStep] = useState(1);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const router = useRouter();
  const { mutateAsync: submitCustomOrder, isPending } = useCreateCustomOrder();
  const { isAuthenticated } = useAuthStore();
  const isAdmin = useIsAdmin();
  // The billing country's currency once saved, the IP country's until then.
  const { currency } = useUserCurrency();
  const billing = useNeedsBilling();
  const [billingOpen, setBillingOpen] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    watch,
    trigger,
    reset,
    control,
    formState: { errors },
  } = useForm<CustomFormValues>({
    resolver: zodResolver(customFormSchema),
    defaultValues: EMPTY_FORM,
  });

  const watched = watch();

  // Restore a draft saved when a guest was sent to sign in at submit, so no work
  // is lost. Kept in localStorage (pending-checkout.ts), so it also survives a
  // new account's verification email opening in another tab.
  useEffect(() => {
    const saved = pendingCheckoutFor('custom', RETURN_PATH);
    if (!saved) return;
    const draft = customFormSchema.partial().safeParse(saved.data);
    if (draft.success) {
      reset({ ...EMPTY_FORM, ...draft.data });
      setStep(4);
      markPendingCheckoutResumed();
    } else {
      clearPendingCheckout();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const validateStep = async () => {
    const fieldsByStep: Record<number, (keyof CustomFormValues)[]> = {
      1: ['occasionType', 'preferredDate'],
      2: ['firstName', 'lastName', 'recipientPhone', 'street', 'city', 'state'],
      3: ['giftType', 'description', 'estimatedBudget'],
      4: [],
    };
    return trigger(fieldsByStep[step]);
  };

  const nextStep = async () => {
    const valid = await validateStep();
    if (valid) setStep((s) => Math.min(s + 1, 4));
  };

  const prevStep = () => setStep((s) => Math.max(s - 1, 1));

  const onSubmit = async (data: CustomFormValues) => {
    // Auth is only required at submit. Guests keep their draft and sign in first.
    if (!isAuthenticated) {
      const path = savePendingCheckout({ kind: 'custom', returnPath: RETURN_PATH, label: 'your custom gift', data });
      toast.info('Sign in or create an account to send your request. Your details are saved.');
      router.push(withRedirect('/login', path));
      return;
    }

    // No billing address yet: ask for it here, then send (see the dialog).
    if (billing.needsBilling) {
      setBillingOpen(true);
      return;
    }
    await sendRequest(data);
  };

  const sendRequest = async (data: CustomFormValues) => {
    // First + last name are concatenated into recipientName (no DB change);
    // street/city/state map straight to the existing delivery columns.
    const payload: CustomOrderInput & { deliveryStreet?: string } = {
      occasionType: data.occasionType,
      giftType: data.giftType,
      preferredDate: data.preferredDate || undefined,
      estimatedBudget: data.estimatedBudget ? Number(data.estimatedBudget) : undefined,
      currency,
      description: data.description,
      recipientName: `${data.firstName.trim()} ${data.lastName.trim()}`,
      recipientPhone: data.recipientPhone,
      deliveryStreet: data.street.trim(),
      deliveryCity: data.city.trim(),
      deliveryState: data.state,
      personalMessage: data.personalMessage || undefined,
      specialInstructions: data.specialInstructions || undefined,
    };

    try {
      await submitCustomOrder(payload);
      clearPendingCheckout();
      setIsSubmitted(true);
      toast.success('Custom gift request submitted!');
    } catch {
      // error handled in hook
    }
  };

  if (isAdmin) {
    return (
      <div className="container mx-auto max-w-lg px-4 py-20">
        <AdminShoppingBlocked action="request custom gifts" />
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="container mx-auto px-4 py-20 max-w-lg text-center">
        <div className="text-6xl mb-6">🎁</div>
        <h1 className="text-2xl font-bold mb-3">Request received!</h1>
        <p className="text-muted-foreground mb-8">
          Our team will review your custom gift request and reach out within 24 hours with a quote
          and confirmation.
        </p>
        <div className="flex gap-3 justify-center">
          <Button onClick={() => router.push('/orders')}>View my orders</Button>
          <Button variant="outline" onClick={() => router.push('/occasions')}>
            Browse occasions
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-10 max-w-2xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Build a custom gift</h1>
        <p className="text-muted-foreground">
          Tell us what you have in mind and we'll make it happen in Nigeria.
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center mb-8">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isCompleted = step > s.id;
          const isCurrent = step === s.id;
          return (
            <div key={s.id} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-medium transition-colors',
                    isCompleted
                      ? 'bg-primary border-primary text-primary-foreground'
                      : isCurrent
                        ? 'border-primary text-primary'
                        : 'border-muted text-muted-foreground',
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </div>
                <span className={cn('text-xs hidden sm:block', isCurrent ? 'text-primary font-medium' : 'text-muted-foreground')}>
                  {s.title}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={cn('h-px flex-1 mx-2 mt-[-16px]', step > s.id ? 'bg-primary' : 'bg-border')} />
              )}
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit(onSubmit)}>
        <Card>
          {/* Step 1: Occasion */}
          {step === 1 && (
            <>
              <CardHeader>
                <CardTitle>What's the occasion?</CardTitle>
                <CardDescription>Help us match the gift to the moment.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-1.5">
                  <Label>Occasion type</Label>
                  <Select
                    value={watched.occasionType}
                    onValueChange={(v) => setValue('occasionType', v, { shouldValidate: true })}
                  >
                    <SelectTrigger aria-label="Occasion type">
                      <SelectValue placeholder="Select an occasion" />
                    </SelectTrigger>
                    <SelectContent>
                      {OCCASIONS.map((o) => (
                        <SelectItem key={o} value={o}>{o}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.occasionType && (
                    <p className="text-destructive text-xs">{errors.occasionType.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="preferredDate">Preferred delivery date (optional)</Label>
                  <Input
                    id="preferredDate"
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={watched.preferredDate ? watched.preferredDate.split('T')[0] : ''}
                    onChange={(e) => {
                      const iso = e.target.value ? new Date(e.target.value).toISOString() : undefined;
                      setValue('preferredDate', iso);
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    We'll do our best to deliver by this date.
                  </p>
                </div>
              </CardContent>
            </>
          )}

          {/* Step 2: Recipient */}
          {step === 2 && (
            <>
              <CardHeader>
                <CardTitle>Who's receiving the gift?</CardTitle>
                <CardDescription>We'll deliver directly to them in Nigeria.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="firstName">First name</Label>
                    <Input id="firstName" {...register('firstName')} placeholder="First name" />
                    {errors.firstName && (
                      <p className="text-destructive text-xs">{errors.firstName.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lastName">Last name</Label>
                    <Input id="lastName" {...register('lastName')} placeholder="Last name" />
                    {errors.lastName && (
                      <p className="text-destructive text-xs">{errors.lastName.message}</p>
                    )}
                  </div>
                </div>

                <Controller
                  control={control}
                  name="recipientPhone"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label htmlFor="recipientPhone">Recipient phone</Label>
                      <Input
                        id="recipientPhone"
                        inputMode="numeric"
                        placeholder="080-1234-5678"
                        value={formatPhone(field.value ?? '')}
                        onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                      />
                      {errors.recipientPhone && (
                        <p className="text-destructive text-xs">{errors.recipientPhone.message}</p>
                      )}
                    </div>
                  )}
                />

                <div className="space-y-1.5">
                  <Label htmlFor="street">Street address</Label>
                  <Input
                    id="street"
                    {...register('street')}
                    placeholder="House number, street name"
                  />
                  {errors.street && (
                    <p className="text-destructive text-xs">{errors.street.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="city">City / Area</Label>
                    <Input
                      id="city"
                      {...register('city')}
                      placeholder="e.g. Victoria Island"
                    />
                    {errors.city && (
                      <p className="text-destructive text-xs">{errors.city.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label>State</Label>
                    <Select
                      value={watched.state}
                      onValueChange={(v) => setValue('state', v, { shouldValidate: true })}
                    >
                      <SelectTrigger aria-label="Delivery state">
                        <SelectValue placeholder="Select state" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {NIGERIAN_STATES.map((s) => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.state && (
                      <p className="text-destructive text-xs">{errors.state.message}</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </>
          )}

          {/* Step 3: Gift details */}
          {step === 3 && (
            <>
              <CardHeader>
                <CardTitle>Describe the gift</CardTitle>
                <CardDescription>The more detail you give, the better we can curate.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label>Gift type</Label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['PHYSICAL', 'EXPERIENCE'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setValue('giftType', type)}
                        className={cn(
                          'flex flex-col items-center gap-2 p-4 rounded-lg border-2 text-sm font-medium transition-colors',
                          watched.giftType === type
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'border-border hover:border-muted-foreground',
                        )}
                      >
                        <span className="text-2xl">{type === 'PHYSICAL' ? '📦' : '✨'}</span>
                        <span>{type === 'PHYSICAL' ? 'Physical gift' : 'Experience'}</span>
                        <span className="text-xs text-muted-foreground font-normal text-center">
                          {type === 'PHYSICAL'
                            ? 'Food, clothing, gadgets, etc.'
                            : 'Spa, dinner, event tickets, etc.'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="description">Describe what you want</Label>
                  <Textarea
                    id="description"
                    {...register('description')}
                    placeholder="e.g. A food hamper with dry foods, cooking oil, and juice, plus a birthday cake. The recipient is a family of 5..."
                    rows={4}
                  />
                  {errors.description && (
                    <p className="text-destructive text-xs">{errors.description.message}</p>
                  )}
                  <p className="text-xs text-muted-foreground">Min. 10 characters. Be as specific as possible.</p>
                </div>

                <Controller
                  control={control}
                  name="estimatedBudget"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label htmlFor="estimatedBudget">
                        Estimated budget in {currency} (optional)
                      </Label>
                      <Input
                        id="estimatedBudget"
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 150"
                        value={field.value ?? ''}
                        onChange={(e) => {
                          // Numbers only, with a single optional decimal point.
                          let v = e.target.value.replace(/[^\d.]/g, '');
                          const parts = v.split('.');
                          if (parts.length > 2) v = `${parts[0]}.${parts.slice(1).join('')}`;
                          field.onChange(v);
                        }}
                      />
                      <p className="text-xs text-muted-foreground">
                        In {currency}, the currency of your billing country.
                      </p>
                      {errors.estimatedBudget && (
                        <p className="text-destructive text-xs">{errors.estimatedBudget.message}</p>
                      )}
                    </div>
                  )}
                />

                <div className="space-y-1.5">
                  <Label htmlFor="personalMessage">Personal message (optional)</Label>
                  <Textarea
                    id="personalMessage"
                    {...register('personalMessage')}
                    placeholder="A message to include with the gift..."
                    rows={2}
                  />
                  {errors.personalMessage && (
                    <p className="text-destructive text-xs">{errors.personalMessage.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="specialInstructions">Special instructions (optional)</Label>
                  <Textarea
                    id="specialInstructions"
                    {...register('specialInstructions')}
                    placeholder="Any allergies, preferences, or packaging instructions..."
                    rows={2}
                  />
                  {errors.specialInstructions && (
                    <p className="text-destructive text-xs">{errors.specialInstructions.message}</p>
                  )}
                </div>
              </CardContent>
            </>
          )}

          {/* Step 4: Review */}
          {step === 4 && (
            <>
              <CardHeader>
                <CardTitle>Review your request</CardTitle>
                <CardDescription>
                  Our team will contact you within 24 hours with a quote.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border p-4 space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Occasion</span>
                    <span className="font-medium">{watched.occasionType}</span>
                  </div>
                  {watched.preferredDate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Preferred date</span>
                      <span className="font-medium">
                        {new Date(watched.preferredDate).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                  <Separator />
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Recipient</span>
                    <span className="font-medium">{watched.firstName} {watched.lastName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Phone</span>
                    <span className="font-medium">{formatPhone(watched.recipientPhone ?? '')}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground shrink-0">Address</span>
                    <span className="font-medium text-right">
                      {[watched.street, watched.city, watched.state].filter(Boolean).join(', ')}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Gift type</span>
                    <Badge variant="secondary">
                      {watched.giftType === 'PHYSICAL' ? '📦 Physical gift' : '✨ Experience'}
                    </Badge>
                  </div>
                  {watched.estimatedBudget && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Budget</span>
                      <span className="font-medium">{watched.estimatedBudget} {currency}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground">Description</span>
                    <p className="mt-1 text-foreground">{watched.description}</p>
                  </div>
                  {watched.personalMessage && (
                    <div>
                      <span className="text-muted-foreground">Personal message</span>
                      <p className="mt-1 italic">"{watched.personalMessage}"</p>
                    </div>
                  )}
                </div>

                <div className="bg-muted rounded-md p-3 text-sm text-muted-foreground">
                  <p>
                    <strong className="text-foreground">No payment yet.</strong> We'll review your request,
                    curate the perfect gift, and send you a quote. You only pay when you approve it.
                  </p>
                </div>
              </CardContent>
            </>
          )}
        </Card>

        {/* Navigation */}
        <div className="flex justify-between mt-6">
          {step > 1 ? (
            <Button type="button" variant="outline" onClick={prevStep}>
              Back
            </Button>
          ) : <div />}

          {step < 4 ? (
            <Button type="button" onClick={nextStep}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Sending your request…' : 'Submit request'}
            </Button>
          )}
        </div>
      </form>

      <Dialog open={billingOpen} onOpenChange={setBillingOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Your billing address</DialogTitle>
            <DialogDescription>
              We only ask once. It is saved to your account, then your request is sent.
            </DialogDescription>
          </DialogHeader>
          <BillingAddressForm
            submitLabel="Save and send request"
            silent
            onSaved={() => {
              setBillingOpen(false);
              void sendRequest(getValues());
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
