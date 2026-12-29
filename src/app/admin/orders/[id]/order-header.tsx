'use client';

/**
 * Top of the order page: back link, reference, badges, Change status, and the
 * "next step" banner that says what the order is waiting for and which tab
 * to open to do it.
 */

import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, Clock, XCircle } from 'lucide-react';
import { shortId } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { useVendorLink } from '@/hooks/use-admin';
import { useOrderFulfilment } from '@/hooks/use-partners';
import { ORDER_SECTIONS, type OrderSection } from '@/lib/admin-order-sections';
import { heldReasonFrom, orderNextStep, type NextStep, type NextStepTone } from '@/lib/admin-order-next-step';
import { CustomisedBadge } from '../bundle-edit-section';
import { QuoteStageBadge, paymentColors, statusColors } from '../order-badges';

const pill = 'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold';

export function OrderHeader({ order, onChangeStatus }: { order: any; onChangeStatus: () => void }) {
  return (
    <div className="space-y-3">
      <Link href="/admin/orders" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
        <ArrowLeft className="h-4 w-4" /> All orders
      </Link>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="space-y-2 min-w-0">
          <h1 className="text-2xl font-bold flex items-center gap-2 flex-wrap">
            Order <span className="font-mono">{shortId(order.id)}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${pill} ${statusColors[order.status] ?? ''}`}>{order.status}</span>
            {order.payment && (
              <span className={`${pill} ${paymentColors[order.payment.status] ?? ''}`}>Payment: {order.payment.status}</span>
            )}
            <QuoteStageBadge quoteStatus={order.quoteStatus} />
            <CustomisedBadge edit={order.bundleEdit} />
            {order.isFlagged && <span className={`${pill} bg-red-100 text-red-800`}>Flagged</span>}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onChangeStatus}>Change status</Button>
      </div>
    </div>
  );
}

/** Everything the next-step rules need, from the order and the two panels' queries. */
function useNextStep(order: any): NextStep {
  const { data: link } = useVendorLink(order.id, Boolean(order.vendor));
  const { data: fulfilment } = useOrderFulfilment(order.id);
  const payouts = fulfilment?.lines.flatMap((l) => l.payouts) ?? [];
  return orderNextStep({
    status: order.status,
    quoteStatus: order.quoteStatus ?? null,
    subscriptionId: order.subscriptionId ?? null,
    paymentStatus: order.payment?.status ?? null,
    vendorName: order.vendor?.name ?? null,
    isFlagged: Boolean(order.isFlagged),
    heldReason: order.subscriptionId ? heldReasonFrom(order.adminNotes) : null,
    refundRequestedAt: order.refundRequestedAt ?? null,
    link: link?.link ?? null,
    payoutsDue: payouts.filter((p) => p.status === 'DUE').length,
    rated: (fulfilment?.ratings.length ?? 0) > 0,
  });
}

const TONES: Record<NextStepTone, { box: string; icon: typeof Clock }> = {
  action: { box: 'border-amber-300 bg-amber-50 text-amber-950', icon: CircleAlert },
  waiting: { box: 'border-sky-200 bg-sky-50 text-sky-950', icon: Clock },
  done: { box: 'border-green-200 bg-green-50 text-green-950', icon: CheckCircle2 },
  closed: { box: 'border-gray-200 bg-gray-50 text-gray-800', icon: XCircle },
};

export function NextStepBanner({
  order,
  current,
  onOpen,
}: {
  order: any;
  current: OrderSection;
  onOpen: (section: OrderSection) => void;
}) {
  const next = useNextStep(order);
  const { box, icon: Icon } = TONES[next.tone];
  const label = ORDER_SECTIONS.find((s) => s.id === next.section)?.label;
  return (
    <div className={`rounded-lg border px-4 py-3 flex items-start gap-3 flex-wrap ${box}`} role="status">
      <Icon className="h-5 w-5 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold">{next.title}</p>
        <p className="text-sm whitespace-pre-wrap">{next.detail}</p>
      </div>
      {next.section !== current && (next.tone === 'action' || next.tone === 'waiting') && (
        <Button size="sm" variant="outline" className="bg-white/70" onClick={() => onOpen(next.section)}>
          Open {label} <ArrowRight className="h-3.5 w-3.5 ml-1" />
        </Button>
      )}
    </div>
  );
}
