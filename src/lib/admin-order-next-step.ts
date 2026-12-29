/**
 * What an order is waiting for, as one sentence at the top of the admin order
 * page, with the tab where it is done. Pure, so the rules are tested without a
 * browser.
 *
 * Checked in order of urgency: a closed order needs nothing; a refund request
 * has a 5-business-day clock; a custom request needs its quote settled before
 * money can move; then the paid order's journey to delivery; then what is left
 * after delivery (paying and rating the partner).
 */

import type { OrderSection } from './admin-order-sections';

/** A vendor link unopened this long is reported. Matches the API's Fulfilment board. */
export const LINK_UNOPENED_HOURS = 48;
const HOUR_MS = 60 * 60 * 1000;

export type NextStepTone = 'action' | 'waiting' | 'done' | 'closed';

export interface NextStep {
  tone: NextStepTone;
  title: string;
  detail: string;
  section: OrderSection;
}

export interface NextStepInput {
  status: string;
  quoteStatus: string | null;
  subscriptionId: string | null;
  paymentStatus: string | null;
  vendorName: string | null;
  isFlagged: boolean;
  /** Why a held subscription box was held (from the order notes), if known. */
  heldReason: string | null;
  refundRequestedAt: string | null;
  /** The partner's link, once loaded. Undefined = not known yet. */
  link?: { issuedAt: string; lastUsedAt: string | null } | null;
  /** Partner payouts waiting to be paid (status DUE). */
  payoutsDue: number;
  /** Whether the partner has been rated for this order. */
  rated: boolean;
}

/** Paid = a succeeded payment, or a subscription cycle (Stripe Billing collected first). */
export const isPaidOrder = (o: Pick<NextStepInput, 'subscriptionId' | 'paymentStatus'>) =>
  Boolean(o.subscriptionId) || o.paymentStatus === 'SUCCEEDED';

const step = (tone: NextStepTone, section: OrderSection, title: string, detail: string): NextStep => ({
  tone,
  section,
  title,
  detail,
});

function closedStep(o: NextStepInput): NextStep | null {
  if (o.status === 'CANCELLED') return step('closed', 'overview', 'Cancelled', 'Nothing more to do on this order.');
  if (o.status === 'REFUNDED') return step('closed', 'money', 'Refunded', 'The refund is recorded under Money.');
  return null;
}

function refundStep(o: NextStepInput): NextStep | null {
  if (!o.refundRequestedAt) return null;
  return step(
    'action',
    'money',
    'Refund requested',
    'Issue the refund, or close the request with a note, within 5 business days.',
  );
}

const QUOTE_STEPS: Record<string, NextStep> = {
  AWAITING_QUOTE: step('action', 'conversation', 'Send a quote', 'This custom request has no price until you quote it.'),
  CHANGES_REQUESTED: step(
    'action',
    'conversation',
    'Send a revised quote',
    'The customer asked for changes to the last quote.',
  ),
  QUOTED: step('waiting', 'conversation', 'Waiting for the customer', 'They have the quote and have not answered yet.'),
  DECLINED: step(
    'action',
    'conversation',
    'Quote declined',
    'Send a new quote to win them back, or cancel the request.',
  ),
};

function quoteStep(o: NextStepInput): NextStep | null {
  return o.quoteStatus ? QUOTE_STEPS[o.quoteStatus] ?? null : null;
}

function paymentStep(o: NextStepInput): NextStep | null {
  if (isPaidOrder(o)) return null;
  const detail = o.quoteStatus === 'ACCEPTED'
    ? 'The customer accepted the quote but has not paid. Nothing goes to a partner until they do.'
    : 'The customer has not paid. Nothing goes to a partner until they do.';
  return step('waiting', 'money', 'Waiting for payment', detail);
}

function linkUnopened(o: NextStepInput, now: Date): boolean {
  if (!o.link || o.link.lastUsedAt) return false;
  return now.getTime() - new Date(o.link.issuedAt).getTime() >= LINK_UNOPENED_HOURS * HOUR_MS;
}

function partnerStep(o: NextStepInput, now: Date): NextStep | null {
  if (o.isFlagged && !o.vendorName) {
    const detail = o.heldReason ?? 'Check the box before assigning a partner.';
    return step('action', 'fulfilment', 'Box held for review', detail);
  }
  if (!o.vendorName) {
    return step('action', 'fulfilment', 'Assign a partner', 'Paid and waiting for a partner in the recipient\'s state.');
  }
  if (o.status !== 'PROCESSING' && o.status !== 'SHIPPED') return null;
  if (linkUnopened(o, now)) {
    return step(
      'action',
      'fulfilment',
      'Partner has not opened their link',
      `${o.vendorName} was sent the order over ${LINK_UNOPENED_HOURS} hours ago. Call them, or resend the link.`,
    );
  }
  const where = o.status === 'SHIPPED' ? 'on its way' : 'being prepared';
  return step('waiting', 'fulfilment', `With ${o.vendorName}`, `The gift is ${where}. Waiting for the delivery photo or the recipient's code.`);
}

function deliveredStep(o: NextStepInput): NextStep | null {
  if (o.status !== 'DELIVERED') return null;
  if (o.payoutsDue > 0) {
    return step('action', 'money', 'Pay the partner', `${o.payoutsDue} partner payout${o.payoutsDue === 1 ? ' is' : 's are'} due.`);
  }
  if (o.vendorName && !o.rated) {
    return step('action', 'fulfilment', 'Rate the partner', `Rate ${o.vendorName} on this delivery: it ranks them for the next order.`);
  }
  return step('done', 'overview', 'Delivered', 'Nothing left to do on this order.');
}

export function orderNextStep(o: NextStepInput, now = new Date()): NextStep {
  return (
    closedStep(o) ??
    refundStep(o) ??
    quoteStep(o) ??
    paymentStep(o) ??
    partnerStep(o, now) ??
    deliveredStep(o) ??
    step('waiting', 'overview', o.status, 'No action is waiting on you.')
  );
}

/**
 * Why a subscription cycle was held: the cycle service appends the reason to
 * the order notes, after the first line.
 */
export function heldReasonFrom(adminNotes: string | null | undefined): string | null {
  if (!adminNotes) return null;
  return adminNotes.split(/\r?\n/).slice(1).join('\n').trim() || null;
}
