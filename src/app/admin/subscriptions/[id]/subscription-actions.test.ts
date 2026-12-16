import { describe, expect, it } from 'vitest';
import { ACTION_COPY, actionsFor, notStarted } from './subscription-actions';

const FUTURE = new Date(Date.now() + 10 * 86_400_000).toISOString();
const PAST = new Date(Date.now() - 10 * 86_400_000).toISOString();

/** A per-delivery subscription billing normally. */
const base = {
  status: 'ACTIVE' as const,
  stripeSubscriptionId: 'sub_1',
  cancelAtPeriodEnd: false,
  startsAt: null as string | null,
  billing: 'PER_DELIVERY' as 'PER_DELIVERY' | 'ANNUAL',
  skipNextCycle: false,
  currentPeriodEnd: FUTURE,
  currency: 'CAD',
  annualCancelQuote: null,
};

describe('actionsFor', () => {
  it('offers skip, pause and cancel on a normal subscription', () => {
    expect(actionsFor(base)).toEqual(['SKIP', 'PAUSE', 'CANCEL']);
  });

  it('offers only cancel before the first charge (the API refuses skip and pause then)', () => {
    expect(actionsFor({ ...base, startsAt: FUTURE })).toEqual(['CANCEL']);
    expect(actionsFor({ ...base, startsAt: FUTURE, cancelAtPeriodEnd: true })).toEqual(['UNCANCEL']);
  });

  it('treats a start date in the past as started', () => {
    expect(actionsFor({ ...base, startsAt: PAST })).toEqual(['SKIP', 'PAUSE', 'CANCEL']);
  });

  it('never offers pause on a paid year', () => {
    expect(actionsFor({ ...base, billing: 'ANNUAL' })).toEqual(['SKIP', 'CANCEL']);
  });

  it('offers nothing on a cancelled subscription', () => {
    expect(actionsFor({ ...base, status: 'CANCELLED' })).toEqual([]);
  });
});

describe('ACTION_COPY.CANCEL', () => {
  it('says nothing was charged when cancelling before the first charge', () => {
    expect(ACTION_COPY.CANCEL.effect({ ...base, startsAt: FUTURE })).toMatch(/Nothing has been charged yet/);
  });

  it('writes the annual refund with the shared money format', () => {
    const quote = { feePercent: 10, undelivered: 6, undeliveredValue: 30000, fee: 3000, clawback: 500, refund: 26500 };
    const text = ACTION_COPY.CANCEL.effect({ ...base, billing: 'ANNUAL', annualCancelQuote: quote });
    expect(text).toContain('CA$265.00');
    expect(text).not.toContain('265.00 CAD');
  });
});

describe('notStarted', () => {
  it('is true only for a first charge still to come', () => {
    expect(notStarted({ startsAt: FUTURE })).toBe(true);
    expect(notStarted({ startsAt: PAST })).toBe(false);
    expect(notStarted({ startsAt: null })).toBe(false);
  });
});
