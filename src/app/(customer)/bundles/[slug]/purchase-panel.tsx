'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PencilLine, ShoppingBag } from 'lucide-react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { useCreateOrder, useUpdateOrder } from '@/hooks/use-orders';
import { useCreatePaymentIntent, useVerifyPayment } from '@/hooks/use-checkout';
import { CheckoutElements } from '@/components/checkout/checkout-elements';
import { BillingAddressForm } from '@/components/checkout/billing-address-form';
import { useNeedsBilling } from '@/hooks/use-needs-billing';
import { useUserCurrency } from '@/hooks/use-exchange-rates';
import { formatCurrency, formatDeliveryRange, formatMoney, salePrice } from '@luvngift/shared';
import { SaleBadge, WasPrice, useLiveSale } from '@/components/bundles/sale-price';
import { Button } from '@/components/ui/button';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import type { Bundle, EditedBundleLine, Order as SharedOrder } from '@luvngift/shared';
import { useBundleQuote } from '@/hooks/use-bundles';
import { editForOrder, loadEdit, saveEdit } from '@/lib/bundle-edit';
import { BundleEditor } from './bundle-editor';
import { usePoints } from '@/hooks/use-subscriptions';
import { useAuthStore } from '@/store/auth.store';
import { useIsAdmin } from '@/hooks/use-is-admin';
import { AdminShoppingBlocked } from '@/components/layout/admin-preview';
import { formatPoints, pointsValue } from '@luvngift/shared';
import { withRedirect } from '@/lib/auth-return';
import { bundleItem, track } from '@/lib/analytics';
import {
  clearPendingCheckout,
  markPendingCheckoutResumed,
  pendingCheckoutFor,
  savePendingCheckout,
} from '@/lib/pending-checkout';

/** Points columns the API added after the last shared-package publish. */
type Order = SharedOrder & { pointsRedeemed?: number; pointsDiscount?: number };



const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT', 'Gombe', 'Imo',
  'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa',
  'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba',
  'Yobe', 'Zamfara',
];

const nameRegex = /^[a-zA-Z\s'\-]+$/;

function formatPhone(digits: string): string {
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

const recipientSchema = z.object({
  firstName: z.string().min(1, 'First name is required').regex(nameRegex, 'Letters only'),
  lastName: z.string().min(1, 'Last name is required').regex(nameRegex, 'Letters only'),
  recipientPhone: z.string().min(11, 'Valid phone required').max(11, 'Max 11 digits'),
  street: z.string().min(5, 'Street is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  personalMessage: z.string().max(500).optional(),
  /** YYYY-MM-DD from the date input; '' = no preference. */
  deliveryDate: z
    .string()
    .optional()
    .refine((d) => !d || d >= localToday(), 'Choose today or a later date'),
});

/** Today in the buyer's own calendar, as a date input reads it. */
function localToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * The API takes an ISO datetime. Noon UTC keeps the same calendar day wherever
 * it is displayed (midnight UTC reads as the day before in Canada and the US).
 */
const toPreferredDate = (day: string) => `${day}T12:00:00.000Z`;

type RecipientForm = z.infer<typeof recipientSchema>;

interface Props {
  /** `deliveryWindowDays` is embedded by the API on the bundle read. */
  bundle: Bundle & { deliveryWindowDays?: number };
}

type CheckoutStep = 'billing' | 'recipient' | 'payment';

const STEP_TITLES: Record<CheckoutStep, string> = {
  billing: 'Your billing address',
  recipient: 'Recipient details',
  payment: 'Review & pay',
};

const STEP_DESCRIPTIONS: Record<CheckoutStep, string> = {
  billing: 'We only ask once. It is saved to your account for next time.',
  recipient: 'Tell us where to deliver the gift in Nigeria.',
  payment: 'Confirm your order details and enter your payment information.',
};

export function PurchasePanel({ bundle }: Props) {
  const isAdmin = useIsAdmin();
  return isAdmin ? <AdminShoppingBlocked action="place orders" /> : <CheckoutPanel bundle={bundle} />;
}

function CheckoutPanel({ bundle }: Props) {
  const { currency, convert, ready } = useUserCurrency();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  // 'billing' comes first only when the account has no billing address yet.
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('recipient');
  const billing = useNeedsBilling();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const { mutateAsync: createOrder, isPending: creatingOrder } = useCreateOrder();
  const { mutateAsync: updateOrder, isPending: updatingOrder } = useUpdateOrder();
  const { mutateAsync: createPaymentIntent, isPending: creatingIntent } = useCreatePaymentIntent();
  const { isAuthenticated } = useAuthStore();
  const { data: points } = usePoints(isAuthenticated && checkoutOpen);
  const [usePointsOnOrder, setUsePointsOnOrder] = useState(false);
  const canUsePoints = !!points && points.balance >= points.minRedeem;
  const router = useRouter();
  const returnPath = `/bundles/${bundle.slug}`;
  const edit = useBundleEdit(bundle);

  const { register, handleSubmit, formState: { errors }, control, reset } = useForm<RecipientForm>({
    resolver: zodResolver(recipientSchema),
  });

  /** Opens checkout, filled in from a checkout saved before sign-in if there is one. */
  const openCheckout = useCallback(() => {
    const saved = pendingCheckoutFor('bundle', returnPath);
    const prefill = saved ? recipientSchema.partial().safeParse(saved.data) : null;
    if (prefill?.success) reset(prefill.data);
    setCheckoutOpen(true);
    setCheckoutStep(billing.needsBilling ? 'billing' : 'recipient');
    setOrder(null);
    // Bundle.price is the US$ price of record, in cents.
    track('begin_checkout', { currency: 'USD', value: bundle.price / 100, items: [bundleItem(bundle, bundle.price / 100)] });
  }, [returnPath, reset, billing.needsBilling, bundle]);

  // Back from signing in or signing up with a checkout saved for this bundle:
  // reopen it once, filled in. Never submitted for them: they review and press
  // Continue themselves. A new account has no billing address, so that comes first.
  useEffect(() => {
    if (!isAuthenticated || !billing.ready) return;
    const saved = pendingCheckoutFor('bundle', returnPath);
    if (!saved || saved.resumed) return;
    markPendingCheckoutResumed();
    openCheckout();
  }, [isAuthenticated, billing.ready, returnPath, openCheckout]);

  /** Keeps what they typed and sends them to sign in, coming back here after. */
  const sendToSignIn = (data: RecipientForm) => {
    const path = savePendingCheckout({ kind: 'bundle', returnPath, label: bundle.name, data });
    router.push(withRedirect('/login', path));
  };

  const handleRecipientSubmit = async (data: RecipientForm) => {
    // Signed out: the API would refuse the order (401). Ask them to sign in or
    // create an account instead, keeping the details for when they return.
    if (!isAuthenticated) {
      toast.info('Sign in or create an account to finish. Your details are saved.');
      sendToSignIn(data);
      return;
    }
    const payload = {
      recipientName: `${data.firstName} ${data.lastName}`,
      recipientPhone: data.recipientPhone,
      deliveryAddress: { street: data.street, city: data.city, state: data.state, country: 'Nigeria' },
      personalMessage: data.personalMessage,
    };
    try {
      let targetOrder: Order;
      if (order) {
        targetOrder = await updateOrder({ orderId: order.id, ...payload });
        setOrder(targetOrder);
      } else {
        // A customised bundle needs its current price. Without one the order
        // would go through as the ORIGINAL bundle (e.g. checkout reopened
        // after sign-in before the price loaded), which they did not choose.
        const editFields = editForOrder(
          edit.lines,
          edit.quote.isPlaceholderData ? undefined : edit.quote.data,
          edit.quote.isError,
        );
        if (!editFields.ok) {
          toast.error(editFields.message);
          return;
        }
        // Points are checked when the order is created and spent when it is paid.
        // The API takes off no more than the order allows, so the whole balance is offered.
        targetOrder = await createOrder({
          bundleId: bundle.id,
          // A customised bundle goes with the price the buyer was shown; the API refuses it if that moved.
          ...editFields.fields,
          ...payload,
          ...(data.deliveryDate ? { preferredDeliveryDate: toPreferredDate(data.deliveryDate) } : {}),
          ...(usePointsOnOrder && canUsePoints ? { redeemPoints: points!.balance } : {}),
        } as Parameters<typeof createOrder>[0]);
        setOrder(targetOrder);
        clearPendingCheckout();
        edit.clearSaved();
      }
      track('add_shipping_info', {
        currency: targetOrder.currency,
        value: targetOrder.total / 100,
        customised: Boolean(edit.lines),
        items: [bundleItem(bundle, targetOrder.total / 100)],
      });
      const intent = await createPaymentIntent({ orderId: targetOrder.id });
      setClientSecret(intent.clientSecret);
      setCheckoutStep('payment');
    } catch (err: any) {
      // Signed in when the dialog opened, but the session has since ended.
      if (err?.response?.status === 401) {
        if (!useAuthStore.getState().isAuthenticated) {
          sendToSignIn(data);
        } else {
          // The session could not be renewed (network, deploy): not signed out.
          toast.error('We could not confirm you are signed in. Please try again.');
        }
      }
      // The price of a customised bundle moved: show the new one before they try again.
      if (err?.response?.data?.error?.code === 'PRICE_CHANGED') {
        const { data: fresh } = await edit.quote.refetch();
        if (fresh && ready) {
          toast.info(
            `Your bundle is now ${formatCurrency(convert(fresh.usdCents), currency as any)}. Press Continue to order it at this price.`,
          );
        }
      }
      // Anything else is reported by the hooks.
    }
  };

  // A customised bundle's quote already carries the sale; the published price is cut here.
  const liveSale = useLiveSale(bundle.sale);
  const sale = edit.lines ? (edit.quote.data?.sale ?? null) : liveSale;
  const usdPrice = edit.lines
    ? edit.quote.data?.usdCents
    : liveSale ? salePrice(bundle.price, liveSale.percent) : bundle.price;
  const listPrice = edit.lines ? edit.quote.data?.listUsdCents : bundle.price;
  const displayPrice = ready && usdPrice !== undefined ? formatCurrency(convert(usdPrice), currency as any) : null;
  const wasPrice = sale && ready && listPrice !== undefined && listPrice !== usdPrice
    ? formatCurrency(convert(listPrice), currency as any)
    : null;
  const editBlocks = !!edit.lines && (!edit.quote.data || edit.quote.isFetching || edit.quote.data.belowMinimum);
  // Why the customised price could not be worked out (an item withdrawn, editing switched off).
  const quoteError = edit.lines && edit.quote.isError
    ? ((edit.quote.error as any)?.response?.data?.error?.message as string | undefined)
      ?? "We couldn't price your customised bundle."
    : null;

  return (
    <div className="rounded-lg border p-5">
      {sale && <SaleBadge sale={sale} className="mb-2" />}
      <div className="flex items-baseline justify-between mb-4">
        {displayPrice
          ? <span className="flex items-baseline gap-2"><span className="text-3xl font-bold">{displayPrice}</span>{wasPrice && <WasPrice text={wasPrice} />}</span>
          : quoteError
            ? <span className="text-3xl font-bold text-muted-foreground">—</span>
            : <span className="h-9 w-28 animate-pulse rounded bg-muted inline-block" />}
        <Badge variant="secondary">{ready ? currency : '...'}</Badge>
      </div>
      {quoteError && <p className="-mt-2 mb-2 text-xs text-destructive">{quoteError}</p>}
      {edit.lines && (
        <p className="-mt-2 mb-3 text-xs text-muted-foreground">
          Customised ({edit.lines.length} {edit.lines.length === 1 ? 'item' : 'items'}).{' '}
          <button type="button" className="underline underline-offset-2" onClick={() => edit.apply(null)}>
            Back to the original
          </button>
        </p>
      )}
      {bundle.editable && (
        <Button variant="outline" className="mb-2 w-full gap-2" onClick={() => edit.setEditorOpen(true)}>
          <PencilLine className="h-4 w-4" />
          {edit.lines ? 'Change your bundle' : 'Customise this bundle'}
        </Button>
      )}
      <Button
        size="lg"
        className="w-full gap-2"
        disabled={!billing.ready || editBlocks}
        onClick={openCheckout}
      >
        <ShoppingBag className="h-4 w-4" />
        Continue to checkout
      </Button>
      <p className="text-muted-foreground mt-2 text-center text-xs">
        Delivery included. You&apos;ll review the full order and total before any payment is taken.
      </p>

      {bundle.editable && (
        <BundleEditor
          bundle={bundle}
          value={edit.lines}
          open={edit.editorOpen}
          onOpenChange={edit.setEditorOpen}
          onApply={edit.apply}
        />
      )}

      {/* Checkout Dialog */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent
          className={`max-h-[90vh] overflow-y-auto transition-all ${
            checkoutStep === 'payment' ? 'max-w-2xl' : 'max-w-lg'
          }`}
        >
          <DialogHeader>
            <DialogTitle>{STEP_TITLES[checkoutStep]}</DialogTitle>
            <DialogDescription>{STEP_DESCRIPTIONS[checkoutStep]}</DialogDescription>
          </DialogHeader>

          {/* Step 0 — Billing address, only when the account has none yet */}
          {checkoutStep === 'billing' && (
            <BillingAddressForm
              submitLabel="Continue"
              silent
              onSaved={() => {
                track('billing_saved', { item_id: bundle.id });
                setCheckoutStep('recipient');
              }}
            />
          )}

          {/* Step 1 — Recipient details */}
          {checkoutStep === 'recipient' && (
            <form onSubmit={handleSubmit(handleRecipientSubmit)} className="space-y-4">
              {/* The price they are ordering at, before they press Continue: it can
                  move (the API refuses a stale one and this line updates). */}
              {edit.lines && (
                <div className="flex items-baseline justify-between rounded-md bg-muted/50 px-3 py-2 text-sm">
                  <span>Your customised bundle</span>
                  <span className="font-semibold">{displayPrice ?? (quoteError ? '—' : '…')}</span>
                </div>
              )}
              {quoteError && <p className="text-xs text-destructive">{quoteError}</p>}
              <div className="grid grid-cols-2 gap-3">
                <FloatingInput
                  id="firstName"
                  label="First name"
                  error={errors.firstName?.message}
                  {...register('firstName')}
                />
                <FloatingInput
                  id="lastName"
                  label="Last name"
                  error={errors.lastName?.message}
                  {...register('lastName')}
                />
              </div>

              <Controller
                control={control}
                name="recipientPhone"
                render={({ field }) => (
                  <FloatingInput
                    id="recipientPhone"
                    label="Recipient phone"
                    hint="Their Nigerian number, e.g. 080-1234-567."
                    inputMode="numeric"
                    autoComplete="off"
                    value={formatPhone(field.value ?? '')}
                    onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    onBlur={field.onBlur}
                    error={errors.recipientPhone?.message}
                  />
                )}
              />

              <FloatingInput
                id="street"
                label="Delivery street address (Nigeria)"
                error={errors.street?.message}
                {...register('street')}
              />

              <div className="grid grid-cols-2 gap-3">
                <FloatingInput id="city" label="City" error={errors.city?.message} {...register('city')} />
                <FloatingSelect id="state" label="State" error={errors.state?.message} {...register('state')}>
                  <option value="">Select state</option>
                  {NIGERIAN_STATES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </FloatingSelect>
              </div>

              <div>
                <FloatingInput
                  id="deliveryDate"
                  label="Preferred delivery date (optional)"
                  type="date"
                  min={localToday()}
                  // Sent once, when the order is created: going back from payment cannot change it.
                  disabled={!!order}
                  error={errors.deliveryDate?.message}
                  {...register('deliveryDate')}
                />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {bundle.estimatedDeliveryDays > 0 && (
                    <>
                      Delivery for this bundle takes{' '}
                      {formatDeliveryRange(bundle.estimatedDeliveryDays, bundle.deliveryWindowDays ?? 0)} from
                      your order.{' '}
                    </>
                  )}
                  We&apos;ll do our best to deliver on the date you choose, as long as it allows for
                  that delivery time.
                </p>
              </div>

              <FloatingTextarea
                id="personalMessage"
                label="Personal message (optional)"
                rows={3}
                {...register('personalMessage')}
              />

              {canUsePoints && !order && (
                <label className="flex items-start gap-2.5 rounded-md border p-3 text-sm cursor-pointer hover:bg-muted/40 transition-colors">
                  <input
                    type="checkbox"
                    checked={usePointsOnOrder}
                    onChange={(e) => setUsePointsOnOrder(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>
                    Use my {formatPoints(points!.balance)} points
                    <span className="block text-xs text-muted-foreground">
                      Takes up to {formatMoney(pointsValue(points!.balance, points!.pointsPerCurrencyUnit), currency)} off. Points are
                      only used once you pay.
                    </span>
                  </span>
                </label>
              )}

              {!isAuthenticated && (
                <p className="text-muted-foreground text-xs">
                  Next, you&apos;ll sign in or create an account before paying. We&apos;ll keep these
                  details for you.
                </p>
              )}

              <Button type="submit" className="w-full" disabled={creatingOrder || updatingOrder || creatingIntent}>
                {(creatingOrder || updatingOrder || creatingIntent) ? (
                  <><Spinner size="sm" className="mr-2" />Setting up payment...</>
                ) : isAuthenticated ? 'Continue to payment' : 'Sign in to continue'}
              </Button>
            </form>
          )}

          {/* Step 2 — Order summary + Stripe payment side by side */}
          {checkoutStep === 'payment' && clientSecret && order && (
            <div className="grid sm:grid-cols-2 gap-6">
              <OrderSummary order={order} bundleName={bundle.name} />
              <div>
                <CheckoutElements clientSecret={clientSecret}>
                  <StripePaymentForm
                    orderId={order.id}
                    amountLabel={formatMoney(order.total, order.currency)}
                    onBack={() => setCheckoutStep('recipient')}
                  />
                </CheckoutElements>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Customised bundle ────────────────────────────────────────────────────────

/**
 * The buyer's edit of this bundle and its price. Kept in the browser so it
 * survives signing in; null = the published bundle at its published price.
 */
function useBundleEdit(bundle: Bundle) {
  const [lines, setLines] = useState<EditedBundleLine[] | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  // Read after mount: the server never sees the browser's storage.
  useEffect(() => {
    if (bundle.editable) setLines(loadEdit(bundle.id));
  }, [bundle.id, bundle.editable]);
  const quote = useBundleQuote(bundle.id, lines);
  const apply = (next: EditedBundleLine[] | null) => {
    if (next) track('customise_bundle', { item_id: bundle.id, item_name: bundle.name, lines: next.length });
    setLines(next);
    saveEdit(bundle.id, next);
  };
  return { lines, quote, apply, editorOpen, setEditorOpen, clearSaved: () => saveEdit(bundle.id, null) };
}

// ─── Order summary ────────────────────────────────────────────────────────────

function OrderSummary({ order, bundleName }: { order: Order; bundleName: string }) {
  const fmt = (cents: number) => formatMoney(cents, order.currency);

  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Sending</p>
        <p className="font-semibold">{bundleName}</p>
      </div>

      <Separator />

      {order.items && order.items.length > 0 && (
        <div className="space-y-2">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between">
              <span className="text-muted-foreground">
                {item.quantity > 1 ? `${item.quantity}× ` : ''}{item.name}
              </span>
            </div>
          ))}
        </div>
      )}

      <Separator />

      <div className="space-y-1.5">
        <div className="flex justify-between text-muted-foreground">
          <span>Subtotal</span>
          <span>{fmt(order.subtotal)}</span>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>Tax</span>
          <span>{order.tax > 0 ? fmt(order.tax) : <span className="text-xs">None</span>}</span>
        </div>
        {!!order.pointsDiscount && (
          <div className="flex justify-between text-green-700">
            <span>Points ({formatPoints(order.pointsRedeemed ?? 0)})</span>
            <span>−{fmt(order.pointsDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between font-semibold text-base pt-1">
          <span>Total due</span>
          <span>{fmt(order.total)}</span>
        </div>
        <p className="text-muted-foreground pt-1 text-xs">
          Delivery to Nigeria is included — there is no separate delivery fee. Your card is
          charged when you complete payment, and we&apos;ll email your order confirmation and
          delivery updates.
        </p>
      </div>

      <Separator />

      <div className="space-y-0.5">
        <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Delivering to</p>
        <p className="font-medium">{order.recipientName}</p>
        {/* The street was missing here. This is the last screen before the card
            is charged, so a buyer could confirm a delivery without ever seeing
            the address they typed — the one field most likely to hold a typo,
            and the one that decides whether the gift arrives. */}
        <p className="text-muted-foreground">{order.deliveryStreet}</p>
        <p className="text-muted-foreground">{order.deliveryCity}, {order.deliveryState}</p>
        <p className="text-muted-foreground">Nigeria</p>
        <p className="text-muted-foreground pt-1">{order.recipientPhone}</p>
      </div>

      {order.personalMessage && (
        <>
          <Separator />
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Message</p>
            <p className="italic text-muted-foreground">"{order.personalMessage}"</p>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Stripe payment form ──────────────────────────────────────────────────────

function StripePaymentForm({
  orderId,
  amountLabel,
  onBack,
}: {
  orderId: string;
  /** Pre-formatted total, shown on the button so the charge is never a surprise. */
  amountLabel: string;
  onBack: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const { mutateAsync: verifyPayment } = useVerifyPayment();
  const [isProcessing, setIsProcessing] = useState(false);

  const handlePay = async () => {
    if (!stripe || !elements) return;
    setIsProcessing(true);
    track('add_payment_info', { order_kind: 'bundle' });

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/orders/${orderId}?success=true`,
      },
      redirect: 'if_required',
    });

    if (error) {
      toast.error(error.message ?? 'Payment failed. Please try again.');
      setIsProcessing(false);
    } else {
      await verifyPayment({ orderId });
      window.location.href = `/orders/${orderId}?success=true`;
    }
  };

  return (
    <div className="space-y-4">
      {/* Saved cards and the "save this card" box are the Payment Element's own,
          enabled by the customer session in CheckoutElements. A separate
          checkbox here saved cards Stripe would never offer back. */}
      <PaymentElement options={{ business: { name: 'Luvngift' } }} />

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} disabled={isProcessing} className="flex-1">
          Back
        </Button>
        <Button onClick={handlePay} disabled={isProcessing || !stripe} className="flex-1">
          {isProcessing ? (
            <><Spinner size="sm" className="mr-2" />Processing...</>
          ) : (
            `Pay ${amountLabel}`
          )}
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        By paying, you agree to our{' '}
        <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
          Terms of Service
        </a>{' '}and{' '}
        <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
          Refund Policy
        </a>.
      </p>
    </div>
  );
}
