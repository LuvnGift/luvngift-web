import { describe, expect, it } from 'vitest';
import {
  heldReasonFrom,
  isPaidOrder,
  LINK_UNOPENED_HOURS,
  orderNextStep,
  type NextStepInput,
} from './admin-order-next-step';

const NOW = new Date('2026-12-15T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 60 * 60 * 1000).toISOString();

/** A paid bundle order with nobody assigned yet. */
const base: NextStepInput = {
  status: 'PENDING',
  quoteStatus: null,
  subscriptionId: null,
  paymentStatus: 'SUCCEEDED',
  vendorName: null,
  isFlagged: false,
  heldReason: null,
  refundRequestedAt: null,
  link: undefined,
  payoutsDue: 0,
  rated: false,
};
const next = (over: Partial<NextStepInput>) => orderNextStep({ ...base, ...over }, NOW);

describe('orderNextStep', () => {
  it('asks for a partner on a paid order with none', () => {
    expect(next({})).toMatchObject({ tone: 'action', section: 'fulfilment', title: 'Assign a partner' });
  });

  it('treats a subscription cycle as paid without a payment row', () => {
    expect(next({ paymentStatus: null, subscriptionId: 'sub' }).title).toBe('Assign a partner');
  });

  it('waits for payment on an unpaid order', () => {
    expect(next({ paymentStatus: 'PENDING' })).toMatchObject({ tone: 'waiting', section: 'money' });
  });

  it('says a quote was accepted but not paid', () => {
    const s = next({ paymentStatus: null, quoteStatus: 'ACCEPTED' });
    expect(s.title).toBe('Waiting for payment');
    expect(s.detail).toMatch(/accepted the quote/);
  });

  it.each([
    ['AWAITING_QUOTE', 'action', 'Send a quote'],
    ['CHANGES_REQUESTED', 'action', 'Send a revised quote'],
    ['QUOTED', 'waiting', 'Waiting for the customer'],
    ['DECLINED', 'action', 'Quote declined'],
  ])('settles the quote first: %s', (quoteStatus, tone, title) => {
    const s = next({ quoteStatus, paymentStatus: null });
    expect(s).toMatchObject({ tone, title, section: 'conversation' });
  });

  it('puts a held box before assigning, with its reason', () => {
    const s = next({ subscriptionId: 'sub', isFlagged: true, heldReason: 'Box over allowance' });
    expect(s).toMatchObject({ title: 'Box held for review', detail: 'Box over allowance' });
  });

  it('reports a link unopened past the threshold', () => {
    const s = next({
      status: 'PROCESSING',
      vendorName: 'Ada Hampers',
      link: { issuedAt: hoursAgo(LINK_UNOPENED_HOURS), lastUsedAt: null },
    });
    expect(s).toMatchObject({ tone: 'action', title: 'Partner has not opened their link' });
  });

  it('waits on the partner while the link is recent or opened', () => {
    const recent = next({ status: 'PROCESSING', vendorName: 'Ada', link: { issuedAt: hoursAgo(2), lastUsedAt: null } });
    const opened = next({
      status: 'SHIPPED',
      vendorName: 'Ada',
      link: { issuedAt: hoursAgo(90), lastUsedAt: hoursAgo(80) },
    });
    expect(recent).toMatchObject({ tone: 'waiting', title: 'With Ada' });
    expect(opened.detail).toMatch(/on its way/);
  });

  it('asks to pay, then rate, after delivery', () => {
    const delivered = { status: 'DELIVERED', vendorName: 'Ada' };
    expect(next({ ...delivered, payoutsDue: 1 })).toMatchObject({ section: 'money', title: 'Pay the partner' });
    expect(next({ ...delivered })).toMatchObject({ section: 'fulfilment', title: 'Rate the partner' });
    expect(next({ ...delivered, rated: true })).toMatchObject({ tone: 'done', title: 'Delivered' });
  });

  it('puts a refund request ahead of everything but a closed order', () => {
    expect(next({ status: 'DELIVERED', refundRequestedAt: hoursAgo(5) }).title).toBe('Refund requested');
    expect(next({ status: 'CANCELLED', refundRequestedAt: hoursAgo(5) }).tone).toBe('closed');
  });

  it('closes cancelled and refunded orders', () => {
    expect(next({ status: 'CANCELLED' }).tone).toBe('closed');
    expect(next({ status: 'REFUNDED' })).toMatchObject({ tone: 'closed', section: 'money' });
  });
});

describe('isPaidOrder', () => {
  it('needs a succeeded payment or a subscription', () => {
    expect(isPaidOrder({ subscriptionId: null, paymentStatus: 'PENDING' })).toBe(false);
    expect(isPaidOrder({ subscriptionId: null, paymentStatus: 'SUCCEEDED' })).toBe(true);
    expect(isPaidOrder({ subscriptionId: 'sub', paymentStatus: null })).toBe(true);
  });
});

describe('heldReasonFrom', () => {
  it('reads the lines after the first', () => {
    expect(heldReasonFrom('Cycle 3\nBox empty')).toBe('Box empty');
    expect(heldReasonFrom('Only a title')).toBeNull();
    expect(heldReasonFrom(null)).toBeNull();
  });
});
