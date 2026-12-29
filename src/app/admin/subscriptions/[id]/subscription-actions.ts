/**
 * What admin may do to a subscription on the subscriber's behalf, and what
 * each action does, in words. Pure, so the rules are tested without a browser.
 * The API enforces the same rules (subscription-lifecycle.ts); this only stops
 * the page offering what it would refuse.
 */

import { formatMoney } from '@luvngift/shared';
import type { AdminSubscriptionAction, AdminSubscriptionDetail } from '@/hooks/use-admin';
import { shortDate } from '../labels';

type Sub = Pick<
  AdminSubscriptionDetail,
  | 'status'
  | 'stripeSubscriptionId'
  | 'cancelAtPeriodEnd'
  | 'startsAt'
  | 'billing'
  | 'skipNextCycle'
  | 'currentPeriodEnd'
  | 'currency'
  | 'annualCancelQuote'
>;

/** The first charge is still to come (a later start the subscriber chose). */
export const notStarted = (s: Pick<Sub, 'startsAt'>, now = Date.now()) =>
  Boolean(s.startsAt && new Date(s.startsAt).getTime() > now);

export const ACTION_COPY: Record<AdminSubscriptionAction, { label: string; effect: (s: Sub) => string }> = {
  SKIP: {
    label: 'Skip next delivery',
    effect: (s) =>
      s.billing === 'ANNUAL'
        ? 'The next delivery of the paid year moves one cycle later. Nothing is charged or refunded; the year still brings the same number of deliveries.'
        : `The next delivery is skipped and not charged. Charges resume on ${shortDate(s.currentPeriodEnd)}.`,
  },
  UNSKIP: { label: 'Restore next delivery', effect: () => 'The next delivery goes ahead and is charged as usual.' },
  PAUSE: { label: 'Pause', effect: () => 'Nothing is charged or delivered until the subscription is resumed.' },
  RESUME: { label: 'Resume', effect: () => 'Charges and deliveries continue on the usual schedule.' },
  CANCEL: {
    label: 'Cancel',
    effect: (s) =>
      notStarted(s)
        ? `Nothing has been charged yet. It ends before the first charge on ${shortDate(s.startsAt!)}: nothing is charged or delivered.`
        : s.billing === 'ANNUAL' && s.annualCancelQuote
        ? `Ends today, part-way through a paid year. ${s.annualCancelQuote.undelivered} deliveries not made are refunded at the price paid, less the ${s.annualCancelQuote.feePercent}% admin fee and the annual discount on those made: ${formatMoney(s.annualCancelQuote.refund, s.currency)} back to the card (Refund Policy § 6).`
        : s.stripeSubscriptionId
        ? `Ends after the current period (${shortDate(s.currentPeriodEnd)}). The delivery already paid for still arrives; nothing more is charged. No refund is issued: refund a delivery from its order.`
        : 'Stripe never set this subscription up, so it is cancelled straight away.',
  },
  UNCANCEL: { label: 'Keep subscription going', effect: () => 'The subscription no longer ends and carries on as usual.' },
};

/** What the subscriber could do themselves right now — an admin can do no more. */
export function actionsFor(s: Sub): AdminSubscriptionAction[] {
  if (s.status === 'CANCELLED') return [];
  if (!s.stripeSubscriptionId) return ['CANCEL'];
  const ending: AdminSubscriptionAction = s.cancelAtPeriodEnd ? 'UNCANCEL' : 'CANCEL';
  // Before the first charge only cancelling applies: skip and pause would move
  // the start, and the API refuses them (409 NOT_STARTED).
  if (notStarted(s)) return [ending];
  if (s.status === 'PAUSED') return ['RESUME', ending];
  // A paid year cannot be paused (the API refuses it).
  if (s.billing === 'ANNUAL') return [s.skipNextCycle ? 'UNSKIP' : 'SKIP', ending];
  return [s.skipNextCycle ? 'UNSKIP' : 'SKIP', 'PAUSE', ending];
}
