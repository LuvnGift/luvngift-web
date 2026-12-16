/**
 * What on a plan needs admin to act, so the page can say so at the top
 * instead of leaving it to be found by scanning every price chip.
 *
 * The same thresholds as the chips and the daily margin alert: a cost-stack
 * price is short once it keeps less than the plan's platform share, a legacy
 * one once its markup falls past the tolerance.
 */
import type { PlanPrice, SubscriptionRules } from '@/hooks/use-admin';

export interface AttentionPlan {
  kind: 'CURATED' | 'BASKET' | 'ALLOWANCE';
  isActive: boolean;
  boxAllowanceNgn: number | null;
  markupBps: number | null;
  platformBps?: number | null;
  contentsCostNgn: number | null;
  contents: { customItem: { isActive: boolean } }[];
  prices: PlanPrice[];
}

export type AttentionReason =
  | 'NOT_PRICED'
  | 'BELOW_MARGIN'
  | 'ANNUAL_NO_SHARE'
  | 'CONTENTS_COST_MOVED'
  | 'INACTIVE_ITEM'
  | 'DISCOUNT_CHANGED';

export const ATTENTION_TEXT: Record<AttentionReason, string> = {
  NOT_PRICED: 'not priced, so subscribers cannot see it',
  BELOW_MARGIN: "a price keeps less than its target at today's rate",
  ANNUAL_NO_SHARE: 'a yearly price leaves no platform share after the discount',
  CONTENTS_COST_MOVED: 'the box costs a different amount in the catalogue now',
  INACTIVE_ITEM: 'the box holds an inactive item',
  DISCOUNT_CHANGED: 'yearly prices use an older discount than Settings',
};

const isStackPlan = (p: AttentionPlan) => p.boxAllowanceNgn !== null && p.platformBps != null;

/** True when this price keeps less than the plan aims for at today's rate. */
export function priceBelowMargin(price: PlanPrice, plan: AttentionPlan, rules?: SubscriptionRules): boolean {
  if (isStackPlan(plan)) {
    const live = price.livePlatformBps ?? null;
    return live !== null && live < plan.platformBps!;
  }
  return (
    price.liveMarkupBps !== null &&
    plan.markupBps !== null &&
    rules !== undefined &&
    price.liveMarkupBps < plan.markupBps - rules.marginTolerancePoints * 100
  );
}

export function attentionReasons(plan: AttentionPlan, rules?: SubscriptionRules): AttentionReason[] {
  const reasons: AttentionReason[] = [];
  const priced = plan.boxAllowanceNgn !== null && (plan.markupBps !== null || plan.platformBps != null);
  // A retired plan with no price sells nothing and bills nobody: not a problem.
  if (!priced) return plan.isActive ? ['NOT_PRICED'] : [];

  if (plan.prices.some((p) => priceBelowMargin(p, plan, rules))) reasons.push('BELOW_MARGIN');
  if (plan.prices.some((p) => p.keptAfterDiscountBps != null && p.keptAfterDiscountBps <= 0)) {
    reasons.push('ANNUAL_NO_SHARE');
  }
  if (plan.kind === 'CURATED') {
    if (plan.contentsCostNgn !== null && plan.contentsCostNgn !== plan.boxAllowanceNgn) {
      reasons.push('CONTENTS_COST_MOVED');
    }
    if (plan.contents.some((c) => !c.customItem.isActive)) reasons.push('INACTIVE_ITEM');
  }
  // Only worth acting on while the plan still takes sign-ups.
  if (plan.isActive && rules && hasStaleDiscount(plan, rules)) reasons.push('DISCOUNT_CHANGED');
  return reasons;
}

/** The discount yearly prices were built with, if they all share one. */
export function publishedDiscountBps(plan: Pick<AttentionPlan, 'prices'>): number | null {
  const annual = plan.prices.filter((p) => p.billing === 'ANNUAL');
  if (!annual.length) return null;
  return annual[0].discountBps ?? 0;
}

function hasStaleDiscount(plan: AttentionPlan, rules: SubscriptionRules): boolean {
  const setting = Math.round(rules.annualDiscountPercent * 100);
  return plan.prices.some((p) => p.billing === 'ANNUAL' && (p.discountBps ?? 0) !== setting);
}
