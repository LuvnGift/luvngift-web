'use client';

/**
 * Fulfilment: everything between "paid" and "delivered". Who has the order,
 * their link, the box (subscriptions), the delivery photo and substitutions,
 * the recipient's code, the custody timeline, receipts and the rating.
 * Partner PAY is on the Money tab.
 */

import { Store, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { heldReasonFrom } from '@/lib/admin-order-next-step';
import { DeliveryProofSection } from '../delivery-proof-section';
import { OrderOpsNotes } from '../order-ops-notes';
import { assignBlock } from '../order-badges';
import { BandLine, PartnerProgressSection } from '../partners-section';
import { SubscriptionBoxSection } from '../subscription-box-section';
import { VendorLinkSection } from '../vendor-link-section';
import { Block, Panel } from './panel';

function PartnerPanel({ order, onAssign }: { order: any; onAssign: () => void }) {
  const blocked = assignBlock(order);
  const held = order.isFlagged && order.subscriptionId ? heldReasonFrom(order.adminNotes) : null;
  return (
    <Panel
      title="Partner"
      icon={Store}
      action={
        <Button variant="outline" size="sm" className="gap-1" onClick={onAssign} disabled={!!blocked}>
          <UserCheck className="h-3.5 w-3.5" /> {order.vendor ? 'Reassign partner' : 'Assign partner'}
        </Button>
      }
    >
      {order.vendor ? (
        <p className="font-medium text-base">{order.vendor.name}</p>
      ) : (
        <p className="italic text-muted-foreground">Not assigned</p>
      )}
      {blocked && <p className="text-xs text-muted-foreground">{blocked}</p>}
      <BandLine orderId={order.id} />
      {order.isFlagged && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-900">
          <p className="font-semibold">Held for review</p>
          <p className="mt-0.5 whitespace-pre-wrap">{held ?? 'Check the box before assigning a partner.'}</p>
        </div>
      )}
    </Panel>
  );
}

export function FulfilmentTab({ order, onAssign }: { order: any; onAssign: () => void }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <PartnerPanel order={order} onAssign={onAssign} />
        {/* Only once a partner is assigned (it hides itself before). */}
        <Block><VendorLinkSection orderId={order.id} /></Block>
      </div>
      {/* Subscription cycles only. */}
      <Block><SubscriptionBoxSection order={order} /></Block>
      <Block><DeliveryProofSection order={order} /></Block>
      <Block><PartnerProgressSection orderId={order.id} /></Block>
      {/* Notes and flags from the Head of Partner Network. */}
      <Block><OrderOpsNotes orderId={order.id} /></Block>
    </div>
  );
}
