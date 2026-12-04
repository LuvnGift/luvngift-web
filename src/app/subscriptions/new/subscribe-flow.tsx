'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { withRedirect } from '@/lib/auth-return';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createAddressSchema, formatMoney, DELIVERIES_PER_YEAR } from '@luvngift/shared';
import { PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { CheckoutElements } from '@/components/checkout/checkout-elements';
import { BillingAddressForm } from '@/components/checkout/billing-address-form';
import { useNeedsBilling } from '@/hooks/use-needs-billing';
import { Check, ArrowLeft, MapPin, PackageOpen, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Separator } from '@/components/ui/separator';
import { FieldError } from '@/components/ui/field-error';
import { useAuthStore } from '@/store/auth.store';
import { useIsAdmin } from '@/hooks/use-is-admin';
import { AdminShoppingBlocked } from '@/components/layout/admin-preview';
import { NIGERIAN_STATES } from '@luvngift/shared';
import {
  usePlans,
  useAddresses,
  useCreateAddress,
  useCatalogue,
  useCreateSubscription,
  useStartDates,
  DIETARY_FLAGS,
  type SubscriptionInterval,
  type BoxPlan,
  type SubstitutionPreference,
  isCurated,
  isBasket,
  useBasketQuote,
} from '@/hooks/use-subscriptions';
import { boxFill, type BoxFill } from '@luvngift/shared';
import { BoxPicker } from '@/components/subscriptions/box-picker';
import { useUserCurrency } from '@/hooks/use-exchange-rates';
import { pickPrice } from '@/components/subscriptions/plan-price';
import { longDate, previewChargeDate } from '@luvngift/shared';
import { OFFERED_INTERVALS, cadenceLabel, cadenceTitle, type OfferedInterval } from '@luvngift/shared';


/** Where a new subscriber lands: their subscriptions, with a confirmation. */
const AFTER_SUBSCRIBE = '/account/subscriptions?subscribed=true';

/** Fallback if a cached plans payload predates box sizing. Matches the API default. */
const DEFAULT_MIN_FILL = 80;


const SUBSTITUTION_OPTIONS: {
  value: SubstitutionPreference;
  label: string;
  body: string;
}[] = [
  {
    value: 'SMART',
    label: 'Smart Substitute (recommended)',
    body: 'We pick the closest equal-or-better replacement so your delivery still arrives on time. You never pay the difference.',
  },
  {
    value: 'ASK_FIRST',
    label: 'Ask me first',
    body: "We'll message you and wait 24 hours. If we don't hear back we substitute as above, so the delivery isn't missed.",
  },
  {
    value: 'NONE',
    label: 'Never substitute',
    body: "Unavailable items are left out and made good on your next delivery, or refunded.",
  },
];

const fmt = formatMoney;

type Step = 'billing' | 'recipient' | 'box' | 'payment';

/**
 * Derived from the shared address schema rather than restated, so the rules the
 * API enforces are the rules the buyer sees. `country` is fixed to Nigeria and
 * `postalCode` is optional, so neither is a form field.
 *
 * Dietary flags are deliberately not collected here — they're captured on the
 * box step and belong to the subscription, and asking twice invites two
 * conflicting answers to a safety question.
 */
const recipientFormSchema = createAddressSchema.pick({
  recipientName: true,
  recipientPhone: true,
  street: true,
  city: true,
  state: true,
});

type RecipientFormValues = z.infer<typeof recipientFormSchema>;

export function SubscribeFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const planSlug = params.get('plan');
  const { isAuthenticated } = useAuthStore();
  const isAdmin = useIsAdmin();

  const [step, setStep] = useState<Step>('recipient');
  const [addressId, setAddressId] = useState<string | null>(null);
  const [interval, setInterval] = useState<OfferedInterval>('MONTHLY');
  const [billing, setBilling] = useState<'PER_DELIVERY' | 'ANNUAL'>('PER_DELIVERY');
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [preference, setPreference] = useState<SubstitutionPreference>('SMART');
  const [dietaryFlags, setDietaryFlags] = useState<string[]>([]);
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  // 'now' = first charge today (the old behaviour); 'date' = the subscriber
  // picks their first delivery and nothing is charged until lead time before it.
  const [startChoice, setStartChoice] = useState<'now' | 'date'>('now');
  const [firstDeliveryDate, setFirstDeliveryDate] = useState('');
  const [intentType, setIntentType] = useState<'setup' | 'payment'>('payment');
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const { data: startDates } = useStartDates();

  // Billing comes first only when the account has none, and is decided once,
  // so the step list does not change under the buyer after they save it. It is
  // saved before the box step because a basket is quoted in the currency of
  // the billing country: quoting first would show one price and charge another.
  const billingNeed = useNeedsBilling();
  const [askedBilling, setAskedBilling] = useState<boolean | null>(null);
  useEffect(() => {
    if (askedBilling !== null || !billingNeed.ready) return;
    setAskedBilling(billingNeed.needsBilling);
    if (billingNeed.needsBilling) setStep('billing');
  }, [askedBilling, billingNeed.ready, billingNeed.needsBilling]);

  const { data: plans, isLoading: plansLoading } = usePlans();
  const plan: BoxPlan | undefined = useMemo(
    () => plans?.find((p) => p.slug === planSlug) ?? plans?.[0],
    [plans, planSlug],
  );
  const basket = isBasket(plan);
  // A basket has no minimum: it is a cart, priced on what is in it.
  const minFill = basket ? 0 : plan?.boxMinFillPercent ?? DEFAULT_MIN_FILL;
  // Same query the box step runs, so this is served from cache: the summary
  // needs the fill too.
  const { data: catalogue } = useCatalogue(addressId ?? undefined, plan?.id);
  const fill = boxFill(picked, catalogue ?? [], minFill);
  const hasItems = Object.keys(picked).length > 0;
  const { data: quote, isFetching: quoting, isError: quoteFailed } = useBasketQuote(
    plan?.id, addressId ?? undefined, picked, basket && hasItems && fill.status !== 'OVER',
  );
  // The price shown must be the price of the basket on screen before it can be confirmed.
  const quoted = basket && hasItems && !quoting && !quoteFailed && quote ? quote : null;
  // For a year, the quote's annual figure at this cadence; otherwise per delivery.
  const basketPrice = !quoted
    ? null
    : billing === 'ANNUAL'
      ? quoted.annual?.amounts[interval] ?? null
      : quoted.amount;
  const boxReady = isCurated(plan) || (fill.status === 'OK' && (!basket || basketPrice !== null));

  const { mutateAsync: createSubscription, isPending: subscribing } = useCreateSubscription();
  const { currency: buyerCurrency } = useUserCurrency();

  if (!isAuthenticated) {
    // Both ways in come back here, with the plan, through every step
    // (register → verification email → login, or Google).
    const here = `/subscriptions/new${planSlug ? `?plan=${encodeURIComponent(planSlug)}` : ''}`;
    return (
      <div className="rounded-lg border p-8 text-center">
        <p className="font-medium">Sign in to set up a subscription</p>
        <p className="text-sm text-muted-foreground mt-1">
          You&apos;ll need an account to manage deliveries and payment.
        </p>
        <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <Link href={withRedirect('/login', here)}>Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={withRedirect('/register', here)}>Create an account</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (isAdmin) return <AdminShoppingBlocked action="subscribe" />;

  if (plansLoading || askedBilling === null) {
    return <div className="flex justify-center py-16"><Spinner size="lg" /></div>;
  }
  if (!plan) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center">
        <p className="font-medium">That plan isn&apos;t available.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/subscriptions">See all plans</Link>
        </Button>
      </div>
    );
  }

  // The row the API will charge: same currency rule on both sides.
  const annualOffered = plan.annualDiscountPercent != null;
  const yearly = billing === 'ANNUAL' && annualOffered;
  const price = pickPrice(plan.prices, interval, buyerCurrency, yearly ? 'ANNUAL' : 'PER_DELIVERY');

  const handleSubscribe = async () => {
    if (!addressId) return;
    // A curated box is the plan's own contents: the API ignores items for it.
    const items = isCurated(plan)
      ? []
      : Object.entries(picked).map(([customItemId, quantity]) => ({ customItemId, quantity }));
    try {
      const result = await createSubscription({
        planId: plan.id,
        addressId,
        interval,
        items,
        substitutionPreference: preference,
        dietaryFlags,
        dietaryNotes: dietaryNotes.trim() || undefined,
        ...(startChoice === 'date' && firstDeliveryDate ? { firstDeliveryDate } : {}),
        ...(basket && basketPrice !== null ? { expectedAmount: basketPrice } : {}),
        ...(yearly ? { billing: 'ANNUAL' as const } : {}),
      });
      setIntentType(result.intentType ?? 'payment');
      setStartsAt(result.startsAt ?? null);
      if (result.clientSecret) {
        setClientSecret(result.clientSecret);
        setStep('payment');
      } else {
        // Nothing to confirm: a zero-value first invoice, or a later start
        // with a card already on file.
        toast.success(
          result.startsAt ? `Subscription booked. It starts on ${longDate(result.startsAt)}.` : 'Subscription active',
        );
        router.push(AFTER_SUBSCRIBE);
      }
    } catch {
      // surfaced by the hook
    }
  };

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-8">
      <div>
        <StepIndicator step={step} withBilling={askedBilling} />

        {step === 'billing' && (
          <div className="space-y-4">
            <div>
              <h2 className="font-semibold">Your billing address</h2>
              <p className="text-sm text-muted-foreground">
                We only ask once. It is saved to your account for next time.
              </p>
            </div>
            <BillingAddressForm submitLabel="Continue" silent onSaved={() => setStep('recipient')} />
          </div>
        )}

        {step === 'recipient' && (
          <RecipientStep
            selectedId={addressId}
            onSelect={setAddressId}
            onNext={() => setStep('box')}
          />
        )}

        {step === 'box' && addressId && (
          <BoxStep
            plan={plan}
            addressId={addressId}
            picked={picked}
            setPicked={setPicked}
            preference={preference}
            setPreference={setPreference}
            dietaryFlags={dietaryFlags}
            setDietaryFlags={setDietaryFlags}
            dietaryNotes={dietaryNotes}
            setDietaryNotes={setDietaryNotes}
            fill={fill}
            minFill={minFill}
            ready={boxReady}
            onBack={() => setStep('recipient')}
            onNext={handleSubscribe}
            submitting={subscribing || (startChoice === 'date' && !firstDeliveryDate)}
          />
        )}

        {step === 'payment' && clientSecret && (
          <CheckoutElements clientSecret={clientSecret}>
            <PaymentStep onBack={() => setStep('box')} intentType={intentType} startsAt={startsAt} />
          </CheckoutElements>
        )}
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-24 h-fit rounded-xl border p-5 space-y-3 text-sm">
        <p className="font-semibold text-base">{plan.name}</p>
        <p className="text-muted-foreground">{plan.description}</p>
        <Separator />

        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Frequency</p>
          <div className="grid grid-cols-3 gap-2">
            {OFFERED_INTERVALS.map((opt) => {
              // A basket has no fixed prices: its cadences are the plan's own list.
              const available = basket
                ? ((plan as { intervals?: string[] }).intervals ?? ['MONTHLY']).includes(opt)
                : plan.prices.some((p) => p.interval === opt);
              if (!available) return null;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={step === 'payment'}
                  onClick={() => setInterval(opt)}
                  className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                    interval === opt ? 'border-foreground bg-muted' : 'hover:bg-muted/50'
                  }`}
                >
                  {cadenceTitle(opt)}
                </button>
              );
            })}
          </div>
        </div>

        {annualOffered && (
          <>
            <Separator />
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Pay</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How you pay">
                {([
                  ['PER_DELIVERY', 'Each delivery', null],
                  ['ANNUAL', 'For the year', `Save ${plan.annualDiscountPercent}%`],
                ] as const).map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={billing === value}
                    disabled={step === 'payment'}
                    onClick={() => setBilling(value)}
                    className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                      billing === value ? 'border-foreground bg-muted' : 'hover:bg-muted/50'
                    }`}
                  >
                    {label}
                    {hint && <span className="block font-normal text-green-700">{hint}</span>}
                  </button>
                ))}
              </div>
              {yearly && (
                <p className="mt-2 text-xs text-muted-foreground">
                  One payment for {DELIVERIES_PER_YEAR[interval]} deliveries, {cadenceLabel(interval)}.
                  It cannot be paused. Cancel part-way and we refund the deliveries not yet made, less
                  a fee and the discount on those made (see our{' '}
                  <Link href="/refund-policy" target="_blank" className="underline underline-offset-2">Refund Policy</Link>).
                </p>
              )}
            </div>
          </>
        )}

        <Separator />
        <FirstDeliveryPicker
          choice={startChoice}
          setChoice={setStartChoice}
          date={firstDeliveryDate}
          setDate={setFirstDeliveryDate}
          startDates={startDates}
          disabled={step === 'payment'}
        />

        <Separator />
        {!isCurated(plan) && !basket && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Box filled</span>
            <span className={fill.status === 'OVER' ? 'text-red-600 font-medium' : ''}>
              {fill.percent}%
            </span>
          </div>
        )}
        <div className="flex justify-between font-semibold text-base">
          <span>{yearly ? 'For the year' : 'Total'}</span>
          <span>
            {basket
              ? basketPrice !== null && quote ? fmt(basketPrice, quote.currency) : quoting ? '…' : '—'
              : price ? fmt(price.amount, price.currency) : '—'}
          </span>
        </div>
        {basket && (
          <p className="text-xs text-muted-foreground">
            {yearly ? 'One all-in price for a year of this basket.' : 'One all-in price per delivery for what is in the basket.'} It is fixed once you subscribe,
            and changes only if you change the basket or we give you notice.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          <ChargeSummary
            cadence={yearly ? 'every year' : cadenceLabel(interval)}
            chargeAt={
              startsAt ??
              (startChoice === 'date' && firstDeliveryDate && startDates
                ? previewChargeDate(firstDeliveryDate, startDates.leadDays)?.toISOString() ?? null
                : null)
            }
          />
        </p>
      </aside>
    </div>
  );
}

function ChargeSummary({ cadence, chargeAt }: { cadence: string; chargeAt: string | null }) {
  if (!chargeAt) return <>Charged today, then {cadence} until you cancel.</>;
  return <>Nothing is charged today. First charge on {longDate(chargeAt)}, then {cadence} until you cancel.</>;
}

/**
 * When the first delivery should arrive. The subscriber picks the DELIVERY
 * date (a birthday, a holiday); the API charges the lead time before it, so
 * nothing is taken until then. The allowed range comes from the API.
 */
function FirstDeliveryPicker({
  choice,
  setChoice,
  date,
  setDate,
  startDates,
  disabled,
}: {
  choice: 'now' | 'date';
  setChoice: (c: 'now' | 'date') => void;
  date: string;
  setDate: (d: string) => void;
  startDates?: { earliest: string; latest: string; leadDays: number; maxDaysAhead: number };
  disabled: boolean;
}) {
  const chargeAt = choice === 'date' && date && startDates ? previewChargeDate(date, startDates.leadDays) : null;
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">First delivery</p>
      <div className="space-y-2">
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="radio"
            name="start"
            className="mt-0.5"
            checked={choice === 'now'}
            disabled={disabled}
            onChange={() => setChoice('now')}
          />
          <span className="text-xs">
            <span className="font-medium">As soon as possible</span>
            {startDates && (
              <span className="block text-muted-foreground">From around {longDate(startDates.earliest)}</span>
            )}
          </span>
        </label>
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="radio"
            name="start"
            className="mt-0.5"
            checked={choice === 'date'}
            disabled={disabled || !startDates}
            onChange={() => {
              setChoice('date');
              if (!date && startDates) setDate(startDates.earliest);
            }}
          />
          <span className="text-xs font-medium">On a date I choose</span>
        </label>
        {choice === 'date' && startDates && (
          <div className="pl-5 space-y-1">
            <Input
              type="date"
              aria-label="First delivery date"
              value={date}
              min={startDates.earliest}
              max={startDates.latest}
              disabled={disabled}
              onChange={(e) => setDate(e.target.value)}
              className="h-8 text-xs"
            />
            <p className="text-xs text-muted-foreground">
              {chargeAt
                ? `We charge your card on ${longDate(chargeAt)}, so the delivery arrives from around the date you chose.`
                : 'That is soon enough that we charge today and start preparing now.'}{' '}
              Up to {startDates.maxDaysAhead} days ahead.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function StepIndicator({ step, withBilling }: { step: Step; withBilling: boolean }) {
  const steps: { key: Step; label: string }[] = [
    ...(withBilling ? [{ key: 'billing' as const, label: 'Billing' }] : []),
    { key: 'recipient', label: 'Recipient' },
    { key: 'box', label: 'Build the box' },
    { key: 'payment', label: 'Payment' },
  ];
  const currentIndex = steps.findIndex((s) => s.key === step);

  return (
    <ol className="flex items-center gap-2 mb-6 text-sm">
      {steps.map((s, i) => (
        <li key={s.key} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
              i < currentIndex
                ? 'bg-green-600 text-white'
                : i === currentIndex
                  ? 'bg-foreground text-background'
                  : 'bg-muted text-muted-foreground'
            }`}
          >
            {i < currentIndex ? <Check className="h-3.5 w-3.5" /> : i + 1}
          </span>
          <span className={i === currentIndex ? 'font-medium' : 'text-muted-foreground'}>
            {s.label}
          </span>
          {i < steps.length - 1 && <span className="text-muted-foreground mx-1">›</span>}
        </li>
      ))}
    </ol>
  );
}

// ─── Step 1: recipient ────────────────────────────────────────────────────────

function RecipientStep({
  selectedId,
  onSelect,
  onNext,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNext: () => void;
}) {
  const { data: addresses, isLoading } = useAddresses();
  const { mutateAsync: createAddress, isPending } = useCreateAddress();
  const [adding, setAdding] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RecipientFormValues>({
    resolver: zodResolver(recipientFormSchema),
    defaultValues: { recipientName: '', recipientPhone: '', street: '', city: '', state: '' },
  });

  const showForm = adding || (!isLoading && (addresses?.length ?? 0) === 0);

  const handleAdd = handleSubmit(async (values) => {
    try {
      const created = await createAddress({ ...values, country: 'Nigeria' });
      onSelect(created.id);
      setAdding(false);
      reset();
    } catch {
      // surfaced by the hook
    }
  });

  if (isLoading) return <div className="flex justify-center py-10"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-semibold flex items-center gap-2">
          <MapPin className="h-4 w-4" /> Who is this for?
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          What we can source depends on where they live, so pick the address first.
        </p>
      </div>

      {addresses && addresses.length > 0 && (
        <ul className="space-y-2">
          {addresses.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => onSelect(a.id)}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  selectedId === a.id ? 'border-foreground bg-muted' : 'hover:bg-muted/50'
                }`}
              >
                <p className="font-medium text-sm">{a.recipientName}</p>
                <p className="text-xs text-muted-foreground">
                  {a.street}, {a.city}, {a.state}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}

      {showForm ? (
        <form onSubmit={handleAdd} noValidate className="rounded-lg border p-4 space-y-3">
          <p className="font-medium text-sm">New recipient</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="recipientName">Full name</Label>
              <Input
                id="recipientName"
                aria-invalid={!!errors.recipientName}
                {...register('recipientName')}
              />
              <FieldError message={errors.recipientName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recipientPhone">Phone</Label>
              <Input
                id="recipientPhone"
                placeholder="+234 801 234 5678"
                aria-invalid={!!errors.recipientPhone}
                {...register('recipientPhone')}
              />
              <FieldError message={errors.recipientPhone?.message} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="street">Street address</Label>
            <Input id="street" aria-invalid={!!errors.street} {...register('street')} />
            <FieldError message={errors.street?.message} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Input id="city" aria-invalid={!!errors.city} {...register('city')} />
              <FieldError message={errors.city?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="state">State</Label>
              <select
                id="state"
                aria-invalid={!!errors.state}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                {...register('state')}
              >
                <option value="">Select state…</option>
                {NIGERIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <FieldError message={errors.state?.message} />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={isPending} size="sm">
              {isPending ? <><Spinner size="sm" className="mr-2" />Saving…</> : 'Save recipient'}
            </Button>
            {(addresses?.length ?? 0) > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          Add a different recipient
        </Button>
      )}

      <Button onClick={onNext} disabled={!selectedId} className="w-full sm:w-auto">
        Continue to the box
      </Button>
    </div>
  );
}

// ─── Step 2: box builder ──────────────────────────────────────────────────────

function BoxStep({
  plan,
  addressId,
  picked,
  setPicked,
  preference,
  setPreference,
  dietaryFlags,
  setDietaryFlags,
  dietaryNotes,
  setDietaryNotes,
  fill,
  minFill,
  ready,
  onBack,
  onNext,
  submitting,
}: {
  plan: BoxPlan;
  addressId: string;
  picked: Record<string, number>;
  setPicked: (v: Record<string, number>) => void;
  preference: SubstitutionPreference;
  setPreference: (v: SubstitutionPreference) => void;
  dietaryFlags: string[];
  setDietaryFlags: (v: string[]) => void;
  dietaryNotes: string;
  setDietaryNotes: (v: string) => void;
  fill: BoxFill;
  minFill: number;
  /** Everything the API will check is in place (and a basket's price is on screen). */
  ready: boolean;
  onBack: () => void;
  onNext: () => void;
  submitting: boolean;
}) {
  const curated = isCurated(plan);
  const basket = isBasket(plan);
  // A curated box needs no picker, so no catalogue either.
  const { data: items, isLoading } = useCatalogue(curated ? undefined : addressId, plan.id);

  if (isLoading && !curated) return <div className="flex justify-center py-10"><Spinner /></div>;

  return (
    <div className="space-y-5">
      {curated ? (
        <CuratedContents plan={plan} />
      ) : (
        <>
          <div>
            <h2 className="font-semibold flex items-center gap-2">
              <PackageOpen className="h-4 w-4" /> {basket ? 'Fill the basket' : 'Build the box'}
            </h2>
            {basket ? (
              <p className="text-sm text-muted-foreground mt-1">
                Add what they need, in any quantity, up to the most one delivery can hold. You pay
                for what is in it, and the price updates as you go.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground mt-1">
                Each item shows how much of the box it takes up. Fill the box to at least{' '}
                <strong>{minFill}%</strong>, using up to <strong>{plan.slotCount}</strong> different
                items in any quantity.
              </p>
            )}
          </div>

          <BoxPicker
            items={items ?? []}
            picked={picked}
            onChange={setPicked}
            slotCount={basket ? 50 : plan.slotCount}
            minFill={minFill}
            basket={basket}
          />
        </>
      )}

      {/* Dietary constraints — safety, so this sits above the preference picker. */}
      <div className="rounded-lg border p-4 space-y-3">
        <div className="flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium text-sm">Allergies & dietary requirements</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              We never substitute across these lines, in either direction. If we can&apos;t find
              something safe, we leave it out rather than risk it.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {DIETARY_FLAGS.map((flag) => (
            <label key={flag} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={dietaryFlags.includes(flag)}
                onChange={() =>
                  setDietaryFlags(
                    dietaryFlags.includes(flag)
                      ? dietaryFlags.filter((f) => f !== flag)
                      : [...dietaryFlags, flag],
                  )
                }
                className="h-3.5 w-3.5"
              />
              {flag}
            </label>
          ))}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dietaryNotes" className="text-xs">
            Anything else we should know? <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="dietaryNotes"
            value={dietaryNotes}
            onChange={(e) => setDietaryNotes(e.target.value)}
            placeholder="e.g. severe reaction to shellfish — please avoid entirely"
          />
        </div>

        {/* This can reveal health or religious information — special-category
            data in the UK/EU — so the consent is stated where it is given. */}
        <p className="text-xs text-muted-foreground">
          Optional. By adding these, you agree that we can use them, and share them with the
          delivery partner who prepares the box, only to keep deliveries safe and suitable. You can
          change or remove them at any time from your account. See our{' '}
          <Link href="/privacy" target="_blank" className="underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      {/* Substitution preference */}
      <div className="rounded-lg border p-4 space-y-2">
        <p className="font-medium text-sm">
          If something isn&apos;t available{' '}
          <a
            href="/substitution-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-normal text-xs underline underline-offset-2 text-muted-foreground hover:text-foreground"
          >
            read our promise
          </a>
        </p>
        {SUBSTITUTION_OPTIONS.map((opt) => (
          <label
            key={opt.value}
            className={`flex items-start gap-2.5 rounded-md border p-2.5 cursor-pointer transition-colors ${
              preference === opt.value ? 'border-foreground bg-muted' : 'hover:bg-muted/40'
            }`}
          >
            <input
              type="radio"
              name="substitutionPreference"
              checked={preference === opt.value}
              onChange={() => setPreference(opt.value)}
              className="mt-0.5 h-3.5 w-3.5"
            />
            <span className="text-sm">
              <span className="font-medium">{opt.label}</span>
              <span className="block text-xs text-muted-foreground mt-0.5">{opt.body}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} disabled={submitting}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <Button onClick={onNext} disabled={submitting || !ready} className="flex-1">
          {submitting ? <><Spinner size="sm" className="mr-2" />Setting up…</> : 'Continue to payment'}
        </Button>
      </div>
    </div>
  );
}

/** A curated box: what arrives every delivery, nothing to choose. */
function CuratedContents({ plan }: { plan: BoxPlan }) {
  return (
    <div>
      <h2 className="font-semibold flex items-center gap-2">
        <PackageOpen className="h-4 w-4" /> What&apos;s in the box
      </h2>
      <p className="text-sm text-muted-foreground mt-1">
        We put this box together, and every delivery brings all of it.
      </p>
      <ul className="mt-3 divide-y rounded-lg border text-sm">
        {(plan.contents ?? []).map((c) => (
          <li key={c.customItem.id} className="flex justify-between gap-3 px-3 py-2">
            <span>{c.customItem.name}</span>
            <span className="text-muted-foreground">× {c.quantity}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Step 3: payment ──────────────────────────────────────────────────────────

function PaymentStep({
  onBack,
  intentType,
  startsAt,
}: {
  onBack: () => void;
  /** 'setup' for a later start: the card is checked and saved, not charged. */
  intentType: 'setup' | 'payment';
  startsAt: string | null;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [processing, setProcessing] = useState(false);
  const deferred = intentType === 'setup';

  const handlePay = async () => {
    if (!stripe || !elements) return;
    setProcessing(true);

    const confirmParams = { return_url: `${window.location.origin}${AFTER_SUBSCRIBE}` };
    const { error } = deferred
      ? await stripe.confirmSetup({ elements, confirmParams, redirect: 'if_required' })
      : await stripe.confirmPayment({ elements, confirmParams, redirect: 'if_required' });

    if (error) {
      toast.error(
        error.message ?? (deferred ? 'We could not save your card. Please try again.' : 'Payment failed. Please try again.'),
      );
      setProcessing(false);
    } else {
      toast.success(
        deferred && startsAt
          ? `Subscription booked. It starts on ${longDate(startsAt)}.`
          : 'Subscription active — your first delivery is being prepared',
      );
      router.push(AFTER_SUBSCRIBE);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="font-semibold">Payment</h2>
      <PaymentElement options={{ business: { name: 'Luvngift' } }} />
      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} disabled={processing}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <Button onClick={handlePay} disabled={processing || !stripe} className="flex-1">
          {processing ? <><Spinner size="sm" className="mr-2" />Processing…</> : deferred ? 'Save card and book' : 'Start subscription'}
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {deferred && startsAt
          ? `Nothing is charged today. Your card is saved and first charged on ${longDate(startsAt)}, then each cycle until you cancel. Cancel before then and you pay nothing.`
          : 'Your card is charged now and then each cycle until you cancel.'}{' '}
        By subscribing you agree to our{' '}
        <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Terms
        </a>{' '}
        and{' '}
        <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Refund Policy
        </a>
        .
      </p>
    </div>
  );
}
