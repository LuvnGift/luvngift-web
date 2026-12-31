'use client';

/**
 * Overview: who ordered what, for whom, and where it is, without scrolling.
 * The details of each area are on their own tab.
 */

import { Gift, MapPin, Package, User } from 'lucide-react';
import { formatDeliveryWindow, formatMoney } from '@luvngift/shared';
import { BundleEditSection } from '../bundle-edit-section';
import { ReviewRequestSection } from '../review-request-section';
import { Block, Panel, Row } from './panel';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** What kind of order this is, in the words admin uses. */
function orderKind(order: any): string {
  if (order.subscription) return `Subscription: ${order.subscription.plan?.name ?? 'plan'}`;
  if (order.quoteStatus) return 'Custom gift request';
  return order.bundle?.name ?? 'Order';
}

function AtAGlance({ order }: { order: any }) {
  return (
    <Panel title="At a glance" icon={Gift}>
      <div className="space-y-1">
        <Row label="What">{orderKind(order)}</Row>
        <Row label="Total">
          {order.quoteStatus === 'AWAITING_QUOTE' ? 'Not quoted yet' : formatMoney(order.total, order.currency)}
        </Row>
        <Row label="Partner">{order.vendor?.name ?? <span className="italic text-muted-foreground">Not assigned</span>}</Row>
        <Row label="Placed">{day(order.createdAt)}</Row>
        {/* Only a date the buyer picked; the window is what we promised either way. */}
        {order.preferredDeliveryDate && <Row label="Buyer asked for">{day(order.preferredDeliveryDate)}</Row>}
        {order.deliveryWindowFrom && order.deliveryWindowTo && (
          <Row label="Promised">{formatDeliveryWindow(order.deliveryWindowFrom, order.deliveryWindowTo)}</Row>
        )}
      </div>
    </Panel>
  );
}

function People({ order }: { order: any }) {
  return (
    <Panel title="Customer and recipient" icon={User}>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-muted-foreground mb-1">Customer (paying)</p>
          <p className="font-medium">{order.user?.username ?? '—'}</p>
          <p className="text-muted-foreground break-all">{order.user?.email ?? '—'}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><MapPin className="h-3 w-3" /> Recipient</p>
          <p className="font-medium">{order.recipientName}</p>
          <p className="text-muted-foreground">{order.recipientPhone}</p>
          <p className="text-muted-foreground mt-1">{order.deliveryStreet}</p>
          <p className="text-muted-foreground">{order.deliveryCity}, {order.deliveryState}</p>
          <p className="text-muted-foreground">{order.deliveryCountry}</p>
        </div>
      </div>
      {order.personalMessage && (
        <div className="border-t pt-3">
          <p className="text-xs text-muted-foreground mb-1">Personal message (goes with the gift)</p>
          <p className="italic">&ldquo;{order.personalMessage}&rdquo;</p>
        </div>
      )}
    </Panel>
  );
}

function Items({ order }: { order: any }) {
  if (!order.items?.length && !order.bundleEdit) return null;
  return (
    <Panel title="Items" icon={Package}>
      {/* The customer changed the bundle at checkout: say what, above the items it produced. */}
      {order.bundleEdit && <BundleEditSection edit={order.bundleEdit} />}
      <ul className="space-y-1">
        {(order.items ?? []).map((item: any) => (
          <li key={item.id} className="flex justify-between gap-3">
            <span className="text-muted-foreground">{item.quantity > 1 ? `${item.quantity}× ` : ''}{item.name}</span>
            {/* Bundle and subscription-box items carry no individual price: both are
                priced as a whole, and OrderItem.price is 0 only because the column
                is non-nullable. Rendering that as CA$0.00 reads like a pricing bug. */}
            {item.price > 0 ? (
              <span className="font-medium">{formatMoney(item.price, order.currency)}</span>
            ) : (
              <span className="text-muted-foreground text-xs">
                {order.subscriptionId ? 'Included in box' : 'Included in bundle'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function OverviewTab({ order }: { order: any }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <AtAGlance order={order} />
        <People order={order} />
      </div>
      <Items order={order} />
      {/* Delivered orders only (it hides itself otherwise): ask for a review now. */}
      <Block><ReviewRequestSection order={order} /></Block>
    </div>
  );
}
