import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  Flag,
  Landmark,
  Link2Off,
  MessageSquare,
  MessageSquareQuote,
  PackageX,
  Star,
  Undo2,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { adminOrderHref } from '@/lib/admin-order-sections';

/**
 * What the dashboard's "Needs attention" queue shows. The API decides what
 * qualifies (`attention-queue.ts` there); this decides the wording, where each
 * card goes and the order, which puts work on money already taken first.
 *
 * Every card opens the page where that work is done, filtered to it where the
 * page can be. Where one item can be opened directly, the API sends the one
 * that has waited longest.
 */

export interface AttentionMetrics {
  customAwaitingAdmin?: number;
  unassignedOrders?: number;
  refundsOverdue?: number;
  refundOverdueOrderId?: string | null;
  boxesHeld?: number;
  linksUnopened?: number;
  undeliveredProof?: number;
  pendingChats?: number;
  pastDueSubscriptions?: number;
  opsFlagsOpen?: number;
  bankDetailsToVerify?: number;
  bankDetailsVendorId?: string | null;
  partnerApplications?: number;
  reviewsToModerate?: number;
}

export interface QueueItem {
  label: string;
  count: number;
  href: string;
  icon: LucideIcon;
  hint: string;
}

/** A card before its count is known, so the label can agree with it. */
interface Card extends Omit<QueueItem, 'label'> {
  label: (count: number) => string;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function attentionQueue(m: AttentionMetrics | undefined): QueueItem[] {
  const n = (v: number | undefined) => v ?? 0;
  const refunds = n(m?.refundsOverdue);
  const banks = n(m?.bankDetailsToVerify);
  const cards: Card[] = [
    {
      label: (c) => plural(c, 'custom request needs you', 'custom requests need you'),
      count: n(m?.customAwaitingAdmin),
      href: '/admin/orders?tab=needs-action',
      icon: MessageSquareQuote,
      hint: 'Quote, revise, or re-quote after a decline',
    },
    {
      label: (c) => plural(c, 'order needs a partner', 'orders need a partner'),
      count: n(m?.unassignedOrders),
      href: '/admin/orders?tab=needs-action',
      icon: UserCheck,
      hint: 'Paid and waiting on assignment',
    },
    {
      label: (c) => plural(c, 'refund request is overdue', 'refund requests are overdue'),
      count: refunds,
      // Opens the longest-waiting one; the others follow from the order list.
      href: m?.refundOverdueOrderId ? adminOrderHref(m.refundOverdueOrderId) : '/admin/orders',
      icon: Undo2,
      hint: refunds > 1
        ? 'Past the 5-business-day target. Opens the oldest'
        : 'Past the 5-business-day target. Refund it or close the request',
    },
    {
      label: (c) => plural(c, 'subscription box is held', 'subscription boxes are held'),
      count: n(m?.boxesHeld),
      href: '/admin/fulfilment',
      icon: PackageX,
      hint: 'Paid, but the box needs review before a partner gets it',
    },
    {
      label: (c) => plural(c, 'partner link unopened', 'partner links unopened'),
      count: n(m?.linksUnopened),
      href: '/admin/fulfilment',
      icon: Link2Off,
      hint: 'Sent over 48 hours ago. Has the partner got the work?',
    },
    {
      label: (c) => plural(c, 'delivery lacks a photo', 'deliveries lack a photo'),
      count: n(m?.undeliveredProof),
      href: '/admin/orders?tab=shipped',
      icon: Camera,
      hint: 'Shipped over 48 hours ago, no photo yet',
    },
    {
      label: (c) => plural(c, 'chat escalated', 'chats escalated'),
      count: n(m?.pendingChats),
      href: '/admin/chat',
      icon: MessageSquare,
      hint: 'A customer is waiting for a human',
    },
    {
      label: (c) => plural(c, 'subscription past due', 'subscriptions past due'),
      count: n(m?.pastDueSubscriptions),
      href: '/admin/subscriptions?status=PAST_DUE',
      icon: AlertTriangle,
      hint: 'Stripe is retrying. Chase the subscriber',
    },
    {
      label: (c) => plural(c, 'flag from the partner team', 'flags from the partner team'),
      count: n(m?.opsFlagsOpen),
      href: '/admin/fulfilment',
      icon: Flag,
      hint: 'Raised by the Head of Partner Network. Resolve when handled',
    },
    {
      label: (c) => plural(c, 'bank account to verify', 'bank accounts to verify'),
      count: banks,
      href: m?.bankDetailsVendorId ? `/admin/vendors/${m.bankDetailsVendorId}` : '/admin/vendors',
      icon: Landmark,
      hint: banks > 1
        ? 'A partner cannot be paid until it is verified. Opens the oldest'
        : 'A partner cannot be paid until it is verified',
    },
    {
      label: (c) => plural(c, 'partner application', 'partner applications'),
      count: n(m?.partnerApplications),
      href: '/admin/vendors',
      icon: BadgeCheck,
      hint: 'Vet, then approve or reject',
    },
    {
      label: (c) => plural(c, 'review to moderate', 'reviews to moderate'),
      count: n(m?.reviewsToModerate),
      href: '/admin/reviews',
      icon: Star,
      hint: 'Waiting to be published or rejected',
    },
  ];
  return cards.map((c) => ({ ...c, label: c.label(c.count) }));
}
