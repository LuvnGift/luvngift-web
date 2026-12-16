'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Pencil, Archive, RotateCcw, Trash2, Users, Calculator, AlertTriangle, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FloatingInput, FloatingTextarea } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  useAdminPlans,
  useCreatePlan,
  useUpdatePlan,
  useDeletePlan,
  usePlanPricingPreview,
  usePublishPlanPricing,
  useAllCatalogueItems,
  type PlanContentLine,
  type PlanKind,
  type PlanInterval,
  type PlanPrice,
  type SubscriberCounts,
  type PricingPreview,
  type SubscriptionRules,
} from '@/hooks/use-admin';
import { FieldError } from '@/components/ui/field-error';
import {
  planFormSchema,
  planPricingFormSchema,
  toPricingInput,
  fieldErrors,
  stackFormValues,
  type PlanPricingFormValues,
} from '@/lib/admin-schemas';
import { CostStackInputs, SPLIT_HEADERS, SplitCells, StackSummary } from '@/components/admin/cost-stack';
import { PriceChangesSection } from './price-changes-section';
import { ContentsEditor, ContentsDialog, contentsCost } from './curated-contents';
import { RepriceBasketsDialog } from './basket-reprice';
import { ATTENTION_TEXT, attentionReasons, priceBelowMargin, publishedDiscountBps } from './plan-attention';
import { OFFERED_INTERVALS, cycleWord, cadenceLabel, formatMoney } from '@luvngift/shared';

// Every price is written one way, everywhere (formatMoney in @luvngift/shared).
const money = formatMoney;
const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;
const pct = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
const cadence = (i: PlanInterval) => cycleWord(i);

interface Plan {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** CURATED: admin sets the box. ALLOWANCE: subscribers fill one (closed to new plans). */
  kind: PlanKind;
  contents: { customItemId: string; quantity: number; customItem: { name: string; isActive: boolean } }[];
  /** A curated box at TODAY's catalogue cost; differs from boxAllowanceNgn once costs move. */
  contentsCostNgn: number | null;
  slotCount: number;
  sortOrder: number;
  isActive: boolean;
  boxAllowanceNgn: number | null;
  /** Legacy markup pricing; null once priced on the cost stack. */
  markupBps: number | null;
  /** The cost stack (kobo / basis points); null on a legacy plan. */
  fulfilmentFeeNgn?: number | null;
  packagingNgn?: number | null;
  platformBps?: number | null;
  intervals: PlanInterval[];
  pricedNgnPerUsd: number | null;
  pricedAt: string | null;
  prices: PlanPrice[];
  subscriberCounts: SubscriberCounts;
}

interface DetailsForm {
  name: string;
  description: string;
  slotCount: string | number;
  sortOrder: string | number;
  isActive: boolean;
}

const EMPTY_DETAILS: DetailsForm = { name: '', description: '', slotCount: 5, sortOrder: 0, isActive: true };
const EMPTY_PRICING: PlanPricingFormValues = {
  sourcingMajor: '',
  packagingMajor: '',
  platformPercent: '',
  intervals: ['MONTHLY'],
};

const pricingOf = (plan: Plan): PlanPricingFormValues => ({
  ...stackFormValues({ goodsNgn: plan.boxAllowanceNgn, packagingNgn: plan.packagingNgn, platformBps: plan.platformBps }),
  intervals: plan.intervals.length ? plan.intervals : ['MONTHLY'],
});

const isStack = (plan: Plan) => plan.boxAllowanceNgn !== null && plan.platformBps != null;

/** A curated plan's details carry no slot count: it has one slot per item. */
const curatedFormSchema = planFormSchema.omit({ slotCount: true });

/** The pricing form with its goods line set from a curated box's catalogue cost. */
const withGoods = (v: PlanPricingFormValues, kobo: number | null): PlanPricingFormValues => ({
  ...v,
  sourcingMajor: kobo ? String(kobo / 100) : '',
});

/** The box has drifted from what its prices were built on. */
const contentsDrifted = (plan: Plan) =>
  plan.kind === 'CURATED' && plan.contentsCostNgn !== null && plan.contentsCostNgn !== plan.boxAllowanceNgn;

export default function AdminSubscriptionPlansPage() {
  const { data, isLoading } = useAdminPlans();
  const deletePlan = useDeletePlan();
  const updatePlan = useUpdatePlan();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [pricing, setPricing] = useState<Plan | null>(null);
  const [contents, setContents] = useState<Plan | null>(null);
  const [repricing, setRepricing] = useState<Plan | null>(null);
  const [lifecycle, setLifecycle] = useState<{ plan: Plan; action: LifecycleAction } | null>(null);

  const plans: Plan[] = data?.data ?? [];
  const rules: SubscriptionRules | undefined = data?.rules;
  const needingAttention = plans
    .map((plan) => ({ plan, reasons: attentionReasons(plan, rules) }))
    .filter((p) => p.reasons.length > 0);

  // Retiring closes a plan to new sign-ups; its subscribers keep billing and
  // stay visible here. Delete exists only for a retired plan nobody is on.
  const runLifecycle = async (plan: Plan, action: LifecycleAction) => {
    if (action === 'DELETE') await deletePlan.mutateAsync(plan.id);
    else await updatePlan.mutateAsync({ id: plan.id, isActive: action === 'REINSTATE' });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Subscription plans</h1>
          <p className="text-muted-foreground text-sm max-w-2xl">
            A curated plan delivers the same box every time, chosen from the catalogue. Its goods
            cost is what those items cost in the catalogue; add the branded packaging and the
            platform&apos;s share (the fulfilment fee is the High band fee from Settings → Fulfilment). The US$, CA$ and £ prices are worked out at
            today&apos;s exchange rate when you publish, and stay fixed until you publish again.
            Subscribers see one all-in price.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4 mr-1" /> New plan
        </Button>
      </div>

      {needingAttention.length > 0 && (
        <AttentionBanner
          items={needingAttention}
          onPricing={setPricing}
          onContents={setContents}
        />
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : plans.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">No plans yet.</p>
          <p className="text-sm text-muted-foreground mt-1">
            The public subscriptions page stays empty until you create one.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              rules={rules}
              onEdit={() => setEditing(plan)}
              onPricing={() => setPricing(plan)}
              onContents={() => setContents(plan)}
              onReprice={() => setRepricing(plan)}
              onRetire={() => setLifecycle({ plan, action: 'RETIRE' })}
              onReinstate={() => setLifecycle({ plan, action: 'REINSTATE' })}
              onDelete={() => setLifecycle({ plan, action: 'DELETE' })}
            />
          ))}
        </ul>
      )}

      {creating && <CreatePlanDialog onClose={() => setCreating(false)} />}
      {editing && <EditDetailsDialog plan={editing} onClose={() => setEditing(null)} />}
      {pricing && <PricingDialog plan={pricing} onClose={() => setPricing(null)} />}
      {contents && <ContentsDialog plan={contents} onClose={() => setContents(null)} />}
      {repricing && <RepriceBasketsDialog plan={repricing} onClose={() => setRepricing(null)} />}
      {lifecycle && (
        <LifecycleDialog
          plan={lifecycle.plan}
          action={lifecycle.action}
          onConfirm={() => runLifecycle(lifecycle.plan, lifecycle.action)}
          onClose={() => setLifecycle(null)}
        />
      )}
    </div>
  );
}

// ─── Plan card ────────────────────────────────────────────────────────────────

function PlanCard({
  plan,
  rules,
  onEdit,
  onPricing,
  onContents,
  onReprice,
  onRetire,
  onReinstate,
  onDelete,
}: {
  plan: Plan;
  rules?: SubscriptionRules;
  onEdit: () => void;
  onPricing: () => void;
  onContents: () => void;
  onReprice: () => void;
  onRetire: () => void;
  onReinstate: () => void;
  onDelete: () => void;
}) {
  const priced = plan.boxAllowanceNgn !== null && (plan.markupBps !== null || plan.platformBps != null);
  const live = liveCount(plan.subscriberCounts);
  return (
    <li id={`plan-${plan.id}`} className={`scroll-mt-6 rounded-lg border p-4 ${plan.isActive ? '' : 'opacity-60'}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="font-medium flex items-center gap-2 flex-wrap">
            {plan.name}
            {!plan.isActive && <Badge tone="gray">Retired: closed to new sign-ups</Badge>}
            {plan.kind === 'CURATED' ? (
              <Badge tone="blue">Curated box</Badge>
            ) : plan.kind === 'BASKET' ? (
              <Badge tone="blue">Basket{plan.boxAllowanceNgn ? ` · up to ${naira(plan.boxAllowanceNgn)}` : ''}</Badge>
            ) : (
              <Badge tone="gray">Fill-your-own · {plan.slotCount} slot{plan.slotCount === 1 ? '' : 's'}</Badge>
            )}
            {!priced && <Badge tone="red">Not priced: hidden from subscribers</Badge>}
          </p>
          <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
          {plan.kind === 'CURATED' && (
            <p className="text-xs mt-2">
              {plan.contents.map((c) => (
                <span key={c.customItemId} className={c.customItem.isActive ? '' : 'text-red-700'}>
                  {c.quantity} × {c.customItem.name}{c.customItem.isActive ? '' : ' (inactive)'}
                </span>
              )).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, ' · ', el] : [el]), [])}
            </p>
          )}
          {contentsDrifted(plan) && (
            <p className="mt-2 flex gap-1.5 text-xs text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              The box now costs {naira(plan.contentsCostNgn!)} in the catalogue; its prices were built on{' '}
              {plan.boxAllowanceNgn !== null ? naira(plan.boxAllowanceNgn) : 'nothing yet'}. Republish from Pricing.
            </p>
          )}
          {priced && (
            <p className="text-xs text-muted-foreground mt-2">
              Goods <strong className="text-foreground">{naira(plan.boxAllowanceNgn!)}</strong> per delivery
              {isStack(plan) ? (
                <> · fulfilment fee {naira(plan.fulfilmentFeeNgn ?? 0)} (High) · packaging {naira(plan.packagingNgn ?? 0)} · platform{' '}
                  <strong className="text-foreground">{pct(plan.platformBps!)}</strong></>
              ) : (
                <> · markup <strong className="text-foreground">{pct(plan.markupBps!)}</strong> (legacy: republish to use the cost stack)</>
              )}
              {plan.pricedNgnPerUsd && plan.pricedAt && (
                <> · published at ₦{plan.pricedNgnPerUsd.toLocaleString('en-NG')}/US$ on{' '}
                  {new Date(plan.pricedAt).toLocaleDateString()}</>
              )}
            </p>
          )}
          <SubscriberLine planId={plan.id} counts={plan.subscriberCounts} />
          <AnnualDiscountLine plan={plan} rules={rules} />
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {plan.kind === 'BASKET' && (
            <Button size="sm" variant="outline" className="h-8" onClick={onReprice}>
              <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reprice baskets
            </Button>
          )}
          {plan.kind === 'CURATED' && (
            <Button size="sm" variant="outline" className="h-8" onClick={onContents}>
              <Package className="h-3.5 w-3.5 mr-1" /> Box
            </Button>
          )}
          <Button size="sm" variant="outline" className="h-8" onClick={onPricing}>
            <Calculator className="h-3.5 w-3.5 mr-1" /> Pricing
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit} aria-label={`Edit ${plan.name}`}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          {plan.isActive ? (
            <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={onRetire} aria-label={`Retire ${plan.name}`}>
              <Archive className="h-3.5 w-3.5 mr-1" /> Retire
            </Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" className="h-8" onClick={onReinstate} aria-label={`Reinstate ${plan.name}`}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reinstate
              </Button>
              {live === 0 && (
                <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-600" onClick={onDelete} aria-label={`Delete ${plan.name}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {plan.kind === 'BASKET' && (
        <p className="mt-3 text-xs text-muted-foreground">
          Each subscriber pays for their own basket on this stack, at the rate on the day they
          subscribed. Changing the stack applies to new baskets; use Reprice baskets to move existing ones.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {plan.prices.map((price) => (
          <PriceChip key={price.id} price={price} plan={plan} rules={rules} />
        ))}
      </div>
      <PriceChangesSection planId={plan.id} />
    </li>
  );
}

/**
 * A live price and what it earns at today's rate: the platform share for a
 * cost-stack plan (red once the FX buffer is used up), the markup for a legacy
 * one (red past the tolerance). The same rules as the daily alert.
 */
function PriceChip({ price, plan, rules }: { price: PlanPrice; plan: Plan; rules?: SubscriptionRules }) {
  const onSale = plan.intervals.includes(price.interval);
  if (isStack(plan)) return <StackPriceChip price={price} plan={plan} onSale={onSale} />;
  const slipped = priceBelowMargin(price, plan, rules);
  return (
    <span className={`rounded-md border px-2 py-1 text-xs font-medium ${slipped ? 'border-red-300 bg-red-50' : ''}`}>
      {money(price.amount, price.currency)}{' '}
      <span className="text-muted-foreground font-normal">/ {cadence(price.interval)}</span>
      {!onSale && <span className="text-muted-foreground font-normal"> · existing subscribers only</span>}
      {price.liveMarkupBps !== null && (
        <span className={`ml-1.5 font-normal ${slipped ? 'text-red-700 font-semibold' : 'text-muted-foreground'}`}>
          · earning {pct(price.liveMarkupBps)} today{slipped ? ': republish' : ''}
        </span>
      )}
    </span>
  );
}

function StackPriceChip({ price, plan, onSale }: { price: PlanPrice; plan: Plan; onSale: boolean }) {
  const live = price.livePlatformBps ?? null;
  const slipped = priceBelowMargin(price, plan);
  const kept = price.keptAfterDiscountBps ?? null;
  const noShare = kept !== null && kept <= 0;
  return (
    <span className={`rounded-md border px-2 py-1 text-xs font-medium ${slipped || noShare ? 'border-red-300 bg-red-50' : ''}`}>
      {money(price.amount, price.currency)}{' '}
      <span className="text-muted-foreground font-normal">
        {price.billing === 'ANNUAL' ? `/ year, delivered every ${cadence(price.interval)}` : `/ ${cadence(price.interval)}`}
      </span>
      {!onSale && <span className="text-muted-foreground font-normal"> · existing subscribers only</span>}
      {live !== null && (
        <span className={`ml-1.5 font-normal ${slipped ? 'text-red-700 font-semibold' : 'text-muted-foreground'}`}>
          · keeping {pct(live)} today{slipped ? ': republish' : ''}
        </span>
      )}
      {kept !== null && (
        <span className={`ml-1 font-normal ${noShare ? 'text-red-700 font-semibold' : 'text-muted-foreground'}`}>
          · {pct(kept)} after the {pct(price.discountBps ?? 0)} yearly discount
        </span>
      )}
    </span>
  );
}

/**
 * The yearly discount is set once for every plan in Settings, but it comes out
 * of THIS plan's platform share, so it is shown where the share is.
 */
function AnnualDiscountLine({ plan, rules }: { plan: Plan; rules?: SubscriptionRules }) {
  const published = publishedDiscountBps(plan);
  if (published === null) return null;
  const setting = rules ? Math.round(rules.annualDiscountPercent * 100) : null;
  const stale = setting !== null && setting !== published;
  return (
    <p className={`text-xs mt-1 ${stale ? 'text-amber-800' : 'text-muted-foreground'}`}>
      Paid yearly: {pct(published)} off a year of deliveries, taken from the platform share.
      {stale && <> Settings now say {pct(setting)}: republish to apply it.</>}{' '}
      <Link href="/admin/settings#subscription-pricing" className="text-primary hover:underline">
        Change the discount
      </Link>
    </p>
  );
}

// ─── Needs attention ─────────────────────────────────────────────────────────

function AttentionBanner({
  items,
  onPricing,
  onContents,
}: {
  items: { plan: Plan; reasons: ReturnType<typeof attentionReasons> }[];
  onPricing: (p: Plan) => void;
  onContents: (p: Plan) => void;
}) {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
      <p className="font-medium text-amber-900 flex items-center gap-1.5">
        <AlertTriangle className="h-4 w-4" />
        {items.length} plan{items.length === 1 ? ' needs' : 's need'} attention
      </p>
      <ul className="mt-2 space-y-1.5 text-sm">
        {items.map(({ plan, reasons }) => (
          <li key={plan.id} className="flex items-start justify-between gap-3 flex-wrap">
            <span className="min-w-0">
              <a href={`#plan-${plan.id}`} className="font-medium hover:underline">{plan.name}</a>
              {!plan.isActive && <span className="text-muted-foreground"> (retired)</span>}
              <span className="text-amber-900">: {reasons.map((r) => ATTENTION_TEXT[r]).join('; ')}</span>
            </span>
            <span className="flex gap-1 shrink-0">
              {reasons.includes('INACTIVE_ITEM') && (
                <Button size="sm" variant="outline" className="h-7 bg-white" onClick={() => onContents(plan)}>
                  <Package className="h-3.5 w-3.5 mr-1" /> Box
                </Button>
              )}
              <Button size="sm" variant="outline" className="h-7 bg-white" onClick={() => onPricing(plan)}>
                <Calculator className="h-3.5 w-3.5 mr-1" /> Pricing
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Retire / reinstate / delete ─────────────────────────────────────────────

type LifecycleAction = 'RETIRE' | 'REINSTATE' | 'DELETE';

const LIFECYCLE_COPY: Record<LifecycleAction, { title: string; button: string }> = {
  RETIRE: { title: 'Retire', button: 'Retire plan' },
  REINSTATE: { title: 'Reopen', button: 'Reopen to sign-ups' },
  DELETE: { title: 'Delete', button: 'Delete plan' },
};

function LifecycleDialog({
  plan,
  action,
  onConfirm,
  onClose,
}: {
  plan: Plan;
  action: LifecycleAction;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = plan.subscriberCounts;
  const live = liveCount(c);
  const copy = LIFECYCLE_COPY[action];

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message
        ?? 'That did not work. Try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title} &ldquo;{plan.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            {action === 'RETIRE' && 'It closes to new sign-ups and disappears from the public subscriptions page.'}
            {action === 'REINSTATE' && 'It opens to new sign-ups again at its published prices.'}
            {action === 'DELETE' && 'It disappears from this page. This cannot be undone here.'}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border p-3 text-sm">
          <p className="font-medium mb-1">Subscribers on this plan</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-muted-foreground">
            <li>Active: <strong className="text-foreground">{c.ACTIVE}</strong></li>
            <li>Paused: <strong className="text-foreground">{c.PAUSED}</strong></li>
            <li>Payment failing: <strong className={c.PAST_DUE ? 'text-amber-700' : 'text-foreground'}>{c.PAST_DUE}</strong></li>
            <li>Cancelled: <strong className="text-foreground">{c.CANCELLED}</strong></li>
          </ul>
          {action === 'RETIRE' && live > 0 && (
            <p className="mt-2 text-xs">
              The {live} who are still on it keep their box, price and deliveries, and are still billed.
              Nobody is emailed.
            </p>
          )}
          {action === 'REINSTATE' && attentionReasons(plan).includes('NOT_PRICED') && (
            <p className="mt-2 text-xs text-amber-800">It has no price yet, so it stays hidden until you publish one.</p>
          )}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep as is</Button>
          <Button
            variant={action === 'DELETE' ? 'destructive' : 'default'}
            onClick={confirm}
            disabled={busy || (action === 'DELETE' && live > 0)}
          >
            {busy ? <Spinner size="sm" /> : copy.button}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const liveCount = (c: SubscriberCounts) => c.ACTIVE + c.PAUSED + c.PAST_DUE;

/** Subscribers by status. Cancelled are shown apart: they are history, not customers. */
function SubscriberLine({ planId, counts }: { planId: string; counts: SubscriberCounts }) {
  const parts = [
    `${counts.ACTIVE} active`,
    counts.PAUSED ? `${counts.PAUSED} paused` : null,
    counts.PAST_DUE ? `${counts.PAST_DUE} past due` : null,
    counts.CANCELLED ? `${counts.CANCELLED} cancelled` : null,
  ].filter(Boolean);
  return (
    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1 flex-wrap">
      <Users className="h-3 w-3" />
      <span className={counts.PAST_DUE ? 'text-amber-700' : ''}>{parts.join(' · ')}</span>
      {liveCount(counts) + counts.CANCELLED > 0 && (
        <Link href={`/admin/subscriptions?planId=${planId}`} className="text-primary hover:underline ml-1">
          View subscribers
        </Link>
      )}
    </p>
  );
}

function Badge({ tone, children }: { tone: 'gray' | 'blue' | 'red'; children: React.ReactNode }) {
  const tones = {
    gray: 'bg-gray-100 text-gray-700',
    blue: 'bg-blue-100 text-blue-800',
    red: 'bg-red-100 text-red-800',
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

// ─── Dialogs ──────────────────────────────────────────────────────────────────

/** New plans are curated: fill-your-own (allowance) plans are closed to new sign-ups. */
function CreatePlanDialog({ onClose }: { onClose: () => void }) {
  const create = useCreatePlan();
  const { data: catalogue = [] } = useAllCatalogueItems();
  const [details, setDetails] = useState<DetailsForm>(EMPTY_DETAILS);
  const [kind, setKind] = useState<'CURATED' | 'BASKET'>('CURATED');
  const basket = kind === 'BASKET';
  const [contents, setContents] = useState<PlanContentLine[]>([]);
  const [pricing, setPricing] = useState<PlanPricingFormValues>(EMPTY_PRICING);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const preview = usePreviewState(undefined, basket ? undefined : contents, kind);
  // A basket's goods line is its maximum, typed; a curated box's is its catalogue cost.
  const effective = basket ? pricing : withGoods(pricing, contentsCost(contents, catalogue));

  const handleCreate = async () => {
    const d = curatedFormSchema.safeParse(details);
    const p = planPricingFormSchema.safeParse(effective);
    const contentsError = basket || contents.length ? null : 'Choose what the box holds';
    if (!d.success || !p.success || contentsError) {
      setErrors({
        ...(d.success ? {} : fieldErrors(d.error)),
        ...(p.success ? {} : fieldErrors(p.error)),
        ...(contentsError ? { contents: contentsError } : {}),
      });
      return;
    }
    setErrors({});
    try {
      await create.mutateAsync({ ...d.data, kind, ...(basket ? {} : { contents }), ...toPricingInput(p.data) });
      onClose();
    } catch {
      // surfaced by the hook
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !create.isPending) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New subscription plan</DialogTitle>
          <DialogDescription>
            {basket
              ? 'Subscribers fill a basket from the catalogue, up to a maximum, and each pays for what is in theirs.'
              : 'The same box every delivery. Its price is built from what the items cost in the catalogue.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Plan type">
            {([
              ['CURATED', 'Curated box', 'We choose the items'],
              ['BASKET', 'Basket', 'They pick, up to a maximum'],
            ] as const).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={kind === value}
                onClick={() => setKind(value)}
                className={`rounded-md border p-3 text-left text-sm ${kind === value ? 'border-foreground bg-muted' : 'hover:bg-muted/50'}`}
              >
                <span className="font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </button>
            ))}
          </div>
          <DetailsFields value={details} onChange={setDetails} errors={errors} curated />
          {!basket && <ContentsEditor value={contents} onChange={setContents} error={errors.contents} />}
          <PricingFields value={effective} onChange={setPricing} errors={errors} curated={!basket} basket={basket} />
          <PreviewBlock pricing={effective} state={preview} setErrors={setErrors} />
          <div className="flex gap-2 pt-1">
            <Button onClick={handleCreate} disabled={create.isPending || !preview.isFresh(effective)}>
              {create.isPending ? <><Spinner size="sm" className="mr-2" />Creating…</> : 'Create plan'}
            </Button>
            <Button variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Preview the prices first. Creating the plan publishes them at the rate current at that
            moment and sets up the Stripe product and prices.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditDetailsDialog({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const update = useUpdatePlan();
  const [details, setDetails] = useState<DetailsForm>({
    name: plan.name,
    description: plan.description,
    slotCount: plan.slotCount,
    sortOrder: plan.sortOrder,
    isActive: plan.isActive,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const curated = plan.kind === 'CURATED';
  const handleSave = async () => {
    const d = (curated ? curatedFormSchema : planFormSchema).safeParse(details);
    if (!d.success) return setErrors(fieldErrors(d.error));
    try {
      await update.mutateAsync({ id: plan.id, ...d.data });
      onClose();
    } catch {
      // surfaced by the hook
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !update.isPending) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit plan</DialogTitle>
          <DialogDescription>Prices are changed from Pricing, not here.</DialogDescription>
        </DialogHeader>
        <DetailsFields value={details} onChange={setDetails} errors={errors} curated={curated} />
        <div className="flex gap-2 pt-2">
          <Button onClick={handleSave} disabled={update.isPending}>
            {update.isPending ? <><Spinner size="sm" className="mr-2" />Saving…</> : 'Save changes'}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={update.isPending}>Cancel</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PricingDialog({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const publish = usePublishPlanPricing();
  const curated = plan.kind === 'CURATED';
  const [form, setPricing] = useState<PlanPricingFormValues>(pricingOf(plan));
  // A curated plan is always priced on its box at today's catalogue cost (the API does the same).
  const pricing = curated ? withGoods(form, plan.contentsCostNgn) : form;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const preview = usePreviewState(plan.id);
  const increases = preview.data?.lines.some((l) => l.change === 'INCREASE');

  const handlePublish = async () => {
    const p = planPricingFormSchema.safeParse(pricing);
    if (!p.success) return setErrors(fieldErrors(p.error));
    try {
      await publish.mutateAsync({ planId: plan.id, ...toPricingInput(p.data) });
      onClose();
    } catch {
      // surfaced by the hook
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !publish.isPending) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pricing: {plan.name}</DialogTitle>
          <DialogDescription>
            New subscribers pay a published price straight away. Existing subscribers are emailed
            and move to an increase only after the notice period; a decrease reaches them at the
            next daily run.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          {curated && plan.contentsCostNgn === null && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              An item in this box is inactive or has no naira cost. Change the box before repricing.
            </p>
          )}
          <PricingFields value={pricing} onChange={setPricing} errors={errors} curated={curated} basket={plan.kind === 'BASKET'} />
          <PreviewBlock pricing={pricing} state={preview} setErrors={setErrors} />
          {increases && preview.isFresh(pricing) && (
            <p className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Publishing raises some prices. Every affected subscriber is emailed now.
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={handlePublish} disabled={publish.isPending || !preview.isFresh(pricing)}>
              {publish.isPending ? <><Spinner size="sm" className="mr-2" />Publishing…</> : 'Publish pricing'}
            </Button>
            <Button variant="ghost" onClick={onClose} disabled={publish.isPending}>Cancel</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Fields ───────────────────────────────────────────────────────────────────

function DetailsFields({
  value,
  onChange,
  errors,
  curated = false,
}: {
  value: DetailsForm;
  onChange: (v: DetailsForm) => void;
  errors: Record<string, string>;
  curated?: boolean;
}) {
  return (
    <div className="space-y-4">
      <FloatingInput
        id="name"
        label="Name"
        hint="For example: Standard Grocery Box."
        value={value.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
        error={errors.name}
      />
      <FloatingTextarea
        id="description"
        label="Description"
        rows={3}
        value={value.description}
        onChange={(e) => onChange({ ...value, description: e.target.value })}
        error={errors.description}
      />
      <div className="grid sm:grid-cols-2 gap-3">
        {/* Raw string: a cleared input must fail by name, not save as 0. */}
        {!curated && (
          <FloatingInput
            id="slotCount"
            label="Item slots"
            type="number"
            min={1}
            value={value.slotCount}
            onChange={(e) => onChange({ ...value, slotCount: e.target.value })}
            error={errors.slotCount}
            note="The most different items a box may hold."
          />
        )}
        <FloatingInput
          id="sortOrder"
          label="Sort order"
          type="number"
          min={0}
          value={value.sortOrder}
          onChange={(e) => onChange({ ...value, sortOrder: e.target.value })}
          error={errors.sortOrder}
        />
      </div>
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" checked={value.isActive} onChange={(e) => onChange({ ...value, isActive: e.target.checked })} className="h-4 w-4" />
        Active: shown on the public subscriptions page once priced
      </label>
    </div>
  );
}

function PricingFields({
  value,
  onChange,
  errors,
  curated = false,
  basket = false,
}: {
  value: PlanPricingFormValues;
  onChange: (v: PlanPricingFormValues) => void;
  errors: Record<string, string>;
  curated?: boolean;
  basket?: boolean;
}) {
  const toggleInterval = (i: PlanInterval) =>
    onChange({
      ...value,
      intervals: value.intervals.includes(i) ? value.intervals.filter((x) => x !== i) : [...value.intervals, i],
    });
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <p className="text-sm font-medium">Pricing</p>
      <CostStackInputs
        value={value}
        onChange={onChange}
        errors={errors}
        goodsLabel={basket ? 'Basket maximum (₦ per delivery)' : curated ? 'Goods (₦ per delivery)' : 'Box allowance (₦ per delivery)'}
        goodsHint={
          basket
            ? 'The most one basket may cost to buy. The preview shows the price of a full basket.'
            : curated
              ? "The box's catalogue cost. Change the items or their catalogue costs to change it."
              : "What the box's groceries cost to buy. Subscribers fill it from the catalogue."
        }
        goodsReadOnly={curated}
        idPrefix="plan"
      />
      <div className="flex gap-4 text-sm">
        {OFFERED_INTERVALS.map((i) => (
          <label key={i} className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={value.intervals.includes(i)} onChange={() => toggleInterval(i)} className="h-4 w-4" />
            Sold {cadenceLabel(i)}
          </label>
        ))}
        {/* Retired: shown only so a plan still listing it can be unticked and saved. */}
        {value.intervals.includes('BIWEEKLY') && (
          <label className="flex items-center gap-2 cursor-pointer text-red-700">
            <input type="checkbox" checked onChange={() => toggleInterval('BIWEEKLY')} className="h-4 w-4" />
            Every 2 weeks (no longer sold: untick to save)
          </label>
        )}
      </div>
      <FieldError message={errors.intervals} />
    </div>
  );
}

// ─── Preview ──────────────────────────────────────────────────────────────────

/**
 * The preview the publish button depends on. Publishing is only enabled while
 * the inputs still match what was previewed, so what admin saw is what goes
 * live (the API re-reads the rate at publish, which is the same feed).
 */
function usePreviewState(planId?: string, contents?: PlanContentLine[], kind?: PlanKind) {
  const mutation = usePlanPricingPreview();
  const [previewedFor, setPreviewedFor] = useState<string | null>(null);
  // The contents are part of what was previewed: changing the box makes it stale.
  const keyOf = (v: PlanPricingFormValues) => JSON.stringify([v, contents ?? null]);
  return {
    data: mutation.data,
    isPending: mutation.isPending,
    error: (mutation.error as { response?: { data?: { error?: { message?: string } } } } | null)
      ?.response?.data?.error?.message,
    isFresh: (v: PlanPricingFormValues) =>
      previewedFor === keyOf(v) && !!mutation.data && mutation.data.problems.length === 0,
    run: (v: PlanPricingFormValues) => {
      setPreviewedFor(keyOf(v));
      mutation.mutate({ planId, ...toPricingInput(v), ...(contents ? { contents } : {}), ...(kind ? { kind } : {}) });
    },
  };
}

function PreviewBlock({
  pricing,
  state,
  setErrors,
}: {
  pricing: PlanPricingFormValues;
  state: ReturnType<typeof usePreviewState>;
  setErrors: (e: Record<string, string>) => void;
}) {
  const handlePreview = () => {
    const p = planPricingFormSchema.safeParse(pricing);
    if (!p.success) return setErrors(fieldErrors(p.error));
    setErrors({});
    state.run(p.data);
  };
  const stale = state.data && state.data.problems.length === 0 && !state.isFresh(pricing);

  return (
    <div className="space-y-3">
      <Button type="button" variant="outline" onClick={handlePreview} disabled={state.isPending}>
        {state.isPending ? <Spinner size="sm" className="mr-2" /> : <Calculator className="h-4 w-4 mr-1.5" />}
        Preview prices
      </Button>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {stale && <p className="text-xs text-amber-700">The inputs changed since this preview. Preview again before publishing.</p>}
      {state.data && <PreviewTable preview={state.data} />}
    </div>
  );
}

function PreviewTable({ preview }: { preview: PricingPreview }) {
  const { rates } = preview;
  return (
    <div className="space-y-2 text-sm">
      <StackSummary quote={preview} />
      <p className="text-xs text-muted-foreground">
        Local prices use CA${rates.CAD} and £{rates.GBP} per US$. Goods {naira(preview.goodsNgn)}:
        each cycle&apos;s partner line is what that box actually costs.
      </p>
      {preview.problems.map((p) => (
        <p key={p} className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800">{p}</p>
      ))}
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              {['Price', 'Change', ...SPLIT_HEADERS].map((h) => (
                <th key={h} className="px-2 py-1.5 text-left font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.lines.map((l) => (
              <tr key={`${l.interval}-${l.currency}`} className="border-t">
                <td className="px-2 py-1.5 font-medium whitespace-nowrap">
                  {money(l.amount, l.currency)} / {l.billing === 'ANNUAL' ? `year (${cadence(l.interval)})` : cadence(l.interval)}
                </td>
                <td className="px-2 py-1.5 whitespace-nowrap">
                  {l.change === 'NEW'
                    ? 'New'
                    : l.change === 'SAME'
                      ? 'No change'
                      : `${l.change === 'INCREASE' ? 'Up' : 'Down'} from ${money(l.current!, l.currency)}`}
                </td>
                <SplitCells split={l.split} currency={l.currency} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Card fees are estimates from Settings → Subscription pricing. A year&apos;s split is per
        delivery, after the annual discount (which comes out of the platform share). No sales tax is
        charged: the goods are delivered in Nigeria.
      </p>
    </div>
  );
}
