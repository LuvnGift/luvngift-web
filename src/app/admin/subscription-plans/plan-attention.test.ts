import { describe, expect, it } from 'vitest';
import type { PlanPrice, SubscriptionRules } from '@/hooks/use-admin';
import { attentionReasons, priceBelowMargin, publishedDiscountBps, type AttentionPlan } from './plan-attention';

const RULES = {
  minFillPercent: 80,
  marginTolerancePoints: 10,
  cardFeePercent: { USD: 3.5, CAD: 3.5, GBP: 3.5 },
  pointsPerCurrencyUnit: 100,
  annualDiscountPercent: 10,
  annualCancellationFeePercent: 10,
} as SubscriptionRules;

const price = (over: Partial<PlanPrice> = {}): PlanPrice => ({
  id: 'p1',
  interval: 'MONTHLY',
  currency: 'CAD',
  amount: 120_00,
  usdRate: 1,
  liveMarkupBps: null,
  livePlatformBps: 2600,
  billing: 'PER_DELIVERY',
  discountBps: null,
  keptAfterDiscountBps: null,
  ...over,
});

const plan = (over: Partial<AttentionPlan> = {}): AttentionPlan => ({
  kind: 'CURATED',
  isActive: true,
  boxAllowanceNgn: 70_000_00,
  markupBps: null,
  platformBps: 2500,
  contentsCostNgn: 70_000_00,
  contents: [{ customItem: { isActive: true } }],
  prices: [price()],
  ...over,
});

describe('attentionReasons', () => {
  it('has nothing to say about a healthy plan', () => {
    expect(attentionReasons(plan(), RULES)).toEqual([]);
  });

  it('flags an active plan with no price, but not a retired one', () => {
    expect(attentionReasons(plan({ boxAllowanceNgn: null }), RULES)).toEqual(['NOT_PRICED']);
    expect(attentionReasons(plan({ boxAllowanceNgn: null, isActive: false }), RULES)).toEqual([]);
  });

  it('flags a price keeping less than the target share, retired or not', () => {
    const short = { prices: [price({ livePlatformBps: 2400 })] };
    expect(attentionReasons(plan(short), RULES)).toEqual(['BELOW_MARGIN']);
    expect(attentionReasons(plan({ ...short, isActive: false }), RULES)).toEqual(['BELOW_MARGIN']);
  });

  it('flags a yearly price that keeps nothing after the discount', () => {
    const p = plan({ prices: [price({ billing: 'ANNUAL', discountBps: 1000, keptAfterDiscountBps: 0 })] });
    expect(attentionReasons(p, RULES)).toEqual(['ANNUAL_NO_SHARE']);
  });

  it('flags a curated box whose catalogue cost moved or that holds an inactive item', () => {
    const p = plan({ contentsCostNgn: 75_000_00, contents: [{ customItem: { isActive: false } }] });
    expect(attentionReasons(p, RULES)).toEqual(['CONTENTS_COST_MOVED', 'INACTIVE_ITEM']);
  });

  it('flags yearly prices built on a different discount than Settings, only while selling', () => {
    const old = { prices: [price({ billing: 'ANNUAL', discountBps: 500, keptAfterDiscountBps: 1800 })] };
    expect(attentionReasons(plan(old), RULES)).toEqual(['DISCOUNT_CHANGED']);
    expect(attentionReasons(plan({ ...old, isActive: false }), RULES)).toEqual([]);
  });

  it('uses the tolerance for a legacy markup plan', () => {
    const legacy = (live: number) =>
      plan({ kind: 'ALLOWANCE', platformBps: null, markupBps: 6000, prices: [price({ liveMarkupBps: live })] });
    expect(attentionReasons(legacy(5100), RULES)).toEqual([]);
    expect(attentionReasons(legacy(4900), RULES)).toEqual(['BELOW_MARGIN']);
  });
});

describe('priceBelowMargin', () => {
  it('cannot judge a legacy price without the rules', () => {
    const legacy = plan({ platformBps: null, markupBps: 6000 });
    expect(priceBelowMargin(price({ liveMarkupBps: 1000 }), legacy)).toBe(false);
  });
});

describe('publishedDiscountBps', () => {
  it('is null for a plan with no yearly prices', () => {
    expect(publishedDiscountBps(plan())).toBeNull();
    expect(publishedDiscountBps(plan({ prices: [price({ billing: 'ANNUAL', discountBps: 1000 })] }))).toBe(1000);
  });
});
