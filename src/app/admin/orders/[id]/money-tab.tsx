'use client';

/**
 * Money: every amount on the order in one place. What the customer was
 * charged and how they paid, the invoice, refunds, what the partner is owed
 * and paid, and who keeps what.
 */

import { CreditCard, Download, Receipt } from 'lucide-react';
import { useInvoiceDownload } from '@/hooks/use-invoice-download';
import { formatMoney } from '@luvngift/shared';
import { CopyField, paymentColors } from '../order-badges';
import { OrderMoney, PartnerPaySection } from '../partners-section';
import { RefundSection } from '../refund-section';
import { Block, Panel, Row } from './panel';

/** Signed CAD, for the FX differential. Negative = Luvngift absorbed a loss. */
function fmtSignedCad(cents: number) {
  const sign = cents > 0 ? '+' : cents < 0 ? '−' : '';
  return `${sign}${formatMoney(Math.abs(cents), 'CAD')}`;
}

const refundStatusColors: Record<string, string> = {
  succeeded: 'text-green-700',
  pending: 'text-amber-700',
  failed: 'text-red-700',
  canceled: 'text-red-700',
};

function Charged({ order }: { order: any }) {
  const points = order.pointsDiscount ?? 0;
  return (
    <Panel title="What the customer was charged" icon={Receipt}>
      <div className="space-y-1">
        <Row label="Subtotal">{formatMoney(order.subtotal, order.currency)}</Row>
        {order.sale && order.salePercent ? (
          <Row label="Sale">
            <a href={`/admin/sales?sale=${order.sale.id}`} className="text-red-700 hover:underline">
              {order.sale.name}: {order.salePercent}% off (in the subtotal)
            </a>
          </Row>
        ) : null}
        <Row label="Tax">{order.tax > 0 ? formatMoney(order.tax, order.currency) : 'None'}</Row>
        {points > 0 && (
          <Row label={`Points (${(order.pointsRedeemed ?? 0).toLocaleString('en-GB')})`}>
            <span className="text-green-700">−{formatMoney(points, order.currency)}</span>
          </Row>
        )}
        <div className="flex justify-between font-semibold text-base pt-1 border-t mt-1">
          <span>Total</span><span>{formatMoney(order.total, order.currency)}</span>
        </div>
      </div>
      {order.quoteStatus === 'AWAITING_QUOTE' && (
        <p className="rounded-md border border-purple-200 bg-purple-50 p-3 text-xs text-purple-900">
          This is a custom request, so it has no price until you quote it on the Conversation tab.
          It is not a free order.
        </p>
      )}
    </Panel>
  );
}

function Payment({ order }: { order: any }) {
  const payment = order.payment;
  return (
    <Panel title="Payment and invoice" icon={CreditCard}>
      <Row label="Payment">
        {payment ? (
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${paymentColors[payment.status] ?? ''}`}>{payment.status}</span>
        ) : order.subscriptionId ? 'Collected by the subscription' : 'None yet'}
      </Row>
      <Row label="Invoice">
        {order.invoice?.pdfUrl ? (
          <InvoiceDownload orderId={order.id} invoiceNumber={order.invoice.invoiceNumber} />
        ) : (
          <span className="italic text-muted-foreground">Not generated</span>
        )}
      </Row>
      {payment?.stripePaymentIntentId && <CopyField label="Stripe payment intent" value={payment.stripePaymentIntentId} />}
    </Panel>
  );
}

/** Through our own short-lived link: the stored file is not a usable download. */
function InvoiceDownload({ orderId, invoiceNumber }: { orderId: string; invoiceNumber: string }) {
  const download = useInvoiceDownload(orderId, 'admin');
  return (
    <button
      type="button"
      onClick={() => download.mutate()}
      disabled={download.isPending}
      className="inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-60"
    >
      {download.isPending ? 'Preparing…' : `Download ${invoiceNumber}`} <Download className="h-3 w-3" />
    </button>
  );
}

/** Latest refund as Stripe reports it, with the FX differential. */
function StripeRefund({ order }: { order: any }) {
  const payment = order.payment;
  if (!payment?.refundId) return null;
  return (
    <Panel title="Latest refund (Stripe)">
      <div className="space-y-1">
        <Row label="Stripe status">
          <span className={`font-semibold ${refundStatusColors[payment.refundStatus ?? ''] ?? ''}`}>{payment.refundStatus ?? '—'}</span>
        </Row>
        <Row label="Amount refunded">
          {payment.refundAmount != null ? formatMoney(payment.refundAmount, order.currency) : '—'}
        </Row>
        {payment.refundedAt && <Row label="Refunded at">{new Date(payment.refundedAt).toLocaleString()}</Row>}
        {payment.refundCadRate != null && (
          <Row label="CAD rate, purchase → refund">
            <span className="font-mono text-xs">{order.cadExchangeRate?.toFixed(4)} → {payment.refundCadRate.toFixed(4)}</span>
          </Row>
        )}
        {payment.refundFxDeltaCad != null && (
          <div className="flex justify-between pt-1 border-t mt-1 font-medium">
            <span>FX impact (absorbed by Luvngift)</span>
            <span className={payment.refundFxDeltaCad < 0 ? 'text-red-700' : 'text-green-700'}>{fmtSignedCad(payment.refundFxDeltaCad)}</span>
          </div>
        )}
      </div>
      {payment.refundStatus && payment.refundStatus !== 'succeeded' && (
        <p className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
          {payment.refundStatus === 'pending'
            ? 'Stripe has not confirmed this refund yet. It will reconcile automatically when the webhook arrives.'
            : 'This refund did not succeed. The customer has not been credited — resolve manually in Stripe.'}
        </p>
      )}
      <CopyField label="Refund id" value={payment.refundId} />
    </Panel>
  );
}

export function MoneyTab({ order }: { order: any }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Charged order={order} />
        <Payment order={order} />
      </div>
      {/* Paid orders only (it hides itself otherwise): request clock, history, full or partial refund. */}
      <Block><RefundSection order={order} /></Block>
      <StripeRefund order={order} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Block><PartnerPaySection orderId={order.id} /></Block>
        <Block><OrderMoney orderId={order.id} /></Block>
      </div>
    </div>
  );
}
