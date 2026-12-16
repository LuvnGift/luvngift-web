'use client';

/**
 * The small pieces the order list and the order page both draw: status and
 * payment colours, the custom-request badge, the copyable id field, and the
 * rule that decides whether a partner can be assigned.
 */

import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { customOrderVendorBlock, vendorAssignmentBlock, type QuoteStatus } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { ADMIN_STAGE } from '@/lib/custom-orders';

export const ORDER_STATUSES = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'];

export const statusColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  PROCESSING: 'bg-blue-100 text-blue-800',
  SHIPPED: 'bg-indigo-100 text-indigo-800',
  DELIVERED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-gray-100 text-gray-800',
  REFUNDED: 'bg-red-100 text-red-800',
};

export const paymentColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-700',
  SUCCEEDED: 'bg-green-100 text-green-700',
  FAILED: 'bg-red-100 text-red-700',
  REFUNDED: 'bg-gray-100 text-gray-700',
};

/** Small-caps heading used by every block on the order page. */
export const sectionHeading = 'text-xs text-muted-foreground uppercase tracking-wide font-medium';

/** The custom-order gate first (its wording is more specific), then the general one. */
export const assignBlock = (order: any): string | null =>
  customOrderVendorBlock({ quoteStatus: order.quoteStatus, paymentStatus: order.payment?.status ?? null }) ??
  vendorAssignmentBlock({
    status: order.status,
    subscriptionId: order.subscriptionId,
    paymentStatus: order.payment?.status ?? null,
  });

/**
 * Where a custom gift request is, as a badge. Null for every other order.
 *
 * Custom requests are created with a zero total on purpose — the price only
 * exists once an admin quotes them — so without this they render as an
 * ordinary "PENDING $0.00" row, indistinguishable from a broken order.
 */
export function QuoteStageBadge({ quoteStatus }: { quoteStatus?: QuoteStatus | null }) {
  if (!quoteStatus) return null;
  const stage = ADMIN_STAGE[quoteStatus];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${stage.className}`}>
      Custom · {stage.label}
    </span>
  );
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
  toast.success('Copied');
}

/** An id shown in full with a copy button (order, payment intent, refund). */
export function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className={`${sectionHeading} mb-1`}>{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 text-xs bg-muted px-2 py-1.5 rounded break-all">{value}</code>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 shrink-0"
          onClick={() => copyText(value)}
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
