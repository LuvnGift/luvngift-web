import { describe, expect, it } from 'vitest';
import { attentionQueue } from './attention-queue';

const card = (items: ReturnType<typeof attentionQueue>, href: string) => items.find((i) => i.href.startsWith(href));

describe('attentionQueue', () => {
  it('shows every kind of open work, each with a count from the metrics', () => {
    const items = attentionQueue({
      customAwaitingAdmin: 1,
      unassignedOrders: 2,
      refundsOverdue: 3,
      boxesHeld: 4,
      linksUnopened: 5,
      undeliveredProof: 6,
      pendingChats: 7,
      pastDueSubscriptions: 8,
      opsFlagsOpen: 9,
      bankDetailsToVerify: 10,
      partnerApplications: 11,
      reviewsToModerate: 12,
    });
    expect(items.map((i) => i.count)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('opens past-due subscriptions filtered to past due, not the orders list', () => {
    expect(card(attentionQueue({ pastDueSubscriptions: 1 }), '/admin/subscriptions')?.href).toBe(
      '/admin/subscriptions?status=PAST_DUE',
    );
  });

  it('opens the longest-waiting refund request and bank account directly', () => {
    const items = attentionQueue({
      refundsOverdue: 2,
      refundOverdueOrderId: 'order-1',
      bankDetailsToVerify: 1,
      bankDetailsVendorId: 'vendor-1',
    });
    expect(items.find((i) => i.label.startsWith('refund'))?.href).toContain('order-1');
    expect(items.find((i) => i.label.startsWith('bank'))?.href).toBe('/admin/vendors/vendor-1');
  });

  it('falls back to the list when no single item is named', () => {
    const items = attentionQueue({ refundsOverdue: 0, bankDetailsToVerify: 0 });
    expect(items.find((i) => i.label.startsWith('refund'))?.href).toBe('/admin/orders');
    expect(items.find((i) => i.label.startsWith('bank'))?.href).toBe('/admin/vendors');
  });

  it('agrees its label with the count', () => {
    const [one] = attentionQueue({ customAwaitingAdmin: 1 });
    const [many] = attentionQueue({ customAwaitingAdmin: 2 });
    expect(one.label).toBe('custom request needs you');
    expect(many.label).toBe('custom requests need you');
  });

  it('counts zero for everything before metrics load', () => {
    expect(attentionQueue(undefined).every((i) => i.count === 0)).toBe(true);
  });
});
