'use client';

/**
 * Who is fulfilling the order, and what they are owed (admin only). The order
 * page shows these in two tabs: pay and the money split under Money, delivery
 * progress (recipient code, timeline, receipts, rating) under Fulfilment.
 *
 * One partner per order (2026-11-11): one line of goods + the fulfilment fee
 * for the recipient's state band, snapshotted at checkout. The partner is
 * chosen with Assign Vendor (which issues their link) and takes the line;
 * payouts follow the schedule on their profile and are recorded here when
 * paid. The customer sees the same story as a timeline, never names or amounts.
 */

import { useState } from 'react';
import { CheckCircle2, ExternalLink, Pencil, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FloatingInput } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { BAND_LABELS, formatMoney, type OrderSplitView } from '@luvngift/shared';
import { PayoutActionDialog, type PayoutActionTarget } from '@/components/admin/payout-action-dialog';
import {
  ROLE_LABELS,
  nairaLabel,
  payoutModeLabel,
  useConfirmRecipient,
  useOrderFulfilment,
  useRatePartner,
  useReviewReceipt,
  useSetPartnerAmount,
  useRecalculatePayouts,
  useOrderMoney,
  type OrderFulfilment,
  type PartnerLine,
} from '@/hooks/use-partners';

const SELECT = 'h-9 rounded-md border border-input bg-background px-2 text-sm';
const heading = 'text-xs text-muted-foreground uppercase tracking-wide font-medium';
const toKobo = (naira: string) => Math.round(Number(naira) * 100);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const EVENT_LABELS: Record<string, string> = {
  PARTNER_ASSIGNED: 'Partner assigned',
  ITEMS_SOURCED: 'Goods bought',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered (photo)',
  RECIPIENT_CONFIRMED: 'Recipient confirmed',
};

function Loading({ label }: { label: string }) {
  return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner className="h-4 w-4" /> {label}</div>;
}

/** The recipient's state band and today's fee for it. */
export function BandLine({ orderId }: { orderId: string }) {
  const { data } = useOrderFulfilment(orderId);
  if (!data) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {data.order.deliveryState}: {BAND_LABELS[data.band]} band, fee {nairaLabel(data.bandFeeNgn)} today
    </p>
  );
}

/** Money tab: what the partner is owed for this order, its payouts, and the fix-up button. */
export function PartnerPaySection({ orderId }: { orderId: string }) {
  const { data, isLoading } = useOrderFulfilment(orderId);
  if (isLoading) return <Loading label="Loading partner pay…" />;
  if (!data) return null;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <p className={heading}>Partner pay</p>
        <BandLine orderId={orderId} />
      </div>
      <AmountEditor data={data} />
      {data.lines.map((line) => <LineRow key={line.id} line={line} />)}
      {data.lines.length > 0 && !data.lines.some((l) => l.vendor) && (
        <p className="text-xs text-muted-foreground">
          Not assigned yet. Assign a partner on the Fulfilment tab: it sends them their link and gives them this line.
        </p>
      )}
      <RecalculatePayouts data={data} />
    </div>
  );
}

/** Fulfilment tab: what happened after assignment (code, timeline, receipts, rating). */
export function PartnerProgressSection({ orderId }: { orderId: string }) {
  const { data, isLoading } = useOrderFulfilment(orderId);
  if (isLoading) return <Loading label="Loading delivery progress…" />;
  if (!data) return null;
  return (
    <div className="space-y-4">
      <Confirmation data={data} />
      <Timeline data={data} />
      <Receipts data={data} />
      {data.order.status === 'DELIVERED' && <Ratings data={data} />}
    </div>
  );
}


/**
 * What the partner is owed (goods + fee). Opens by itself on an order with no
 * line (a custom gift, or a bundle priced before goods were costed). The fee
 * can be reduced or dropped before (or after) assigning: the partner's link and
 * assignment message show whatever is saved here, and a partner who already
 * holds the order is emailed and texted the change.
 */
function AmountEditor({ data }: { data: OrderFulfilment }) {
  const save = useSetPartnerAmount(data.order.id);
  const current = data.lines.find((l) => l.role === 'FULFILMENT');
  const [open, setOpen] = useState(false);
  // A custom gift with no line yet starts from the Head of Partner Network's goods cost + today's band fee.
  const proposed = !current && data.proposedGoodsNgn ? data.proposedGoodsNgn + data.bandFeeNgn : null;
  const [value, setValue] = useState(current ? String(current.amountNgn / 100) : proposed ? String(proposed / 100) : '');
  const [reason, setReason] = useState('');
  const empty = !current;
  const holder = data.lines.find((l) => l.vendor)?.vendor?.name ?? null;
  const bandLabel = `${BAND_LABELS[data.band]} band fee`;
  // Today's band fee: the line snapshotted goods + the fee at checkout, so this is the usual split.
  const withoutFee = current && current.amountNgn > data.bandFeeNgn ? current.amountNgn - data.bandFeeNgn : null;

  if (!empty && !open) {
    return (
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">
          Usually goods {withoutFee !== null ? nairaLabel(withoutFee) : '(not known)'} + {bandLabel} {nairaLabel(data.bandFeeNgn)}.
        </p>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setOpen(true)}>
          <Pencil className="h-3 w-3 mr-1" /> Change the partner&apos;s pay
        </Button>
      </div>
    );
  }
  const amountNgn = toKobo(value || '0');
  const submit = async () => {
    if (amountNgn <= 0) return;
    await save.mutateAsync({ amountNgn, reason: reason.trim() || undefined });
    setOpen(false);
    setReason('');
  };
  return (
    <div className="rounded-md border p-3 space-y-2">
      <p className="text-sm">
        {empty
          ? `No partner amount on this order yet (a custom gift, or a bundle priced before its goods were costed). Set what the partner is paid: the goods plus the ${bandLabel} (${nairaLabel(data.bandFeeNgn)}).`
          : `What the partner is paid for this order, goods + fee (₦). Usually goods + the ${bandLabel} (${nairaLabel(data.bandFeeNgn)}).`}
      </p>
      {proposed !== null && (
        <p className="text-xs text-muted-foreground">
          Filled in from the proposed goods cost {nairaLabel(data.proposedGoodsNgn!)} + {bandLabel} {nairaLabel(data.bandFeeNgn)}. Check it matches what was agreed.
        </p>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <div className="w-44">
          <FloatingInput
            id="partner-amount"
            label="Partner is owed (₦)"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        {withoutFee !== null && (
          <Button size="sm" variant="outline" className="h-12 text-xs" onClick={() => setValue(String(withoutFee / 100))}>
            Exclude fee ({nairaLabel(withoutFee)})
          </Button>
        )}
      </div>
      <FloatingInput
        id="partner-amount-reason"
        label="Reason (kept in the audit log)"
        hint="For example: the partner agreed to waive the fee for this order."
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      {current && amountNgn < current.amountNgn && amountNgn > 0 && (
        <p className="text-xs text-amber-700">Paying less than goods + the band fee needs the partner&apos;s agreement (Vendor Agreement § 6).</p>
      )}
      <p className="text-xs text-muted-foreground">
        {holder
          ? `${holder} already has this order: they will be emailed and texted the new amount, and their link shows it.`
          : 'The partner sees this amount in their assignment email, SMS and order link.'}
      </p>
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={amountNgn <= 0 || save.isPending}>{save.isPending ? <Spinner size="sm" /> : 'Save amount'}</Button>
        {!empty && <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>}
      </div>
    </div>
  );
}

function LineRow({ line }: { line: PartnerLine }) {
  const live = line.payouts.filter((p) => p.status !== 'CANCELLED');
  return (
    <div className="rounded-md border p-3 space-y-2 text-sm">
      <div>
        <p className="font-medium">{ROLE_LABELS[line.role]} · {nairaLabel(line.amountNgn)}</p>
        <p className="text-xs text-muted-foreground">
          {line.vendor ? line.vendor.name : 'Unassigned'}
          {line.vendor && ` · ${payoutModeLabel(line.payoutMode)}${line.payoutMode === 'SPLIT' && line.splitPercent ? ` (${line.splitPercent}% upfront)` : ''}`}
          {line.vendor && ` · owed ${nairaLabel(line.owedNgn)}`}
        </p>
      </div>
      {live.length > 0 && (
        <ul className="space-y-1.5">
          {live.map((p) => <PayoutRow key={p.id} payout={p} line={line} />)}
        </ul>
      )}
    </div>
  );
}

function PayoutRow({ payout, line }: { payout: PartnerLine['payouts'][number]; line: PartnerLine }) {
  const [mode, setMode] = useState<'pay' | 'cancel' | null>(null);
  const label = `${payout.kind.charAt(0)}${payout.kind.slice(1).toLowerCase()} ${nairaLabel(payout.amountNgn)}`;
  if (payout.status === 'PAID') {
    return (
      <li className="text-xs text-green-700 flex items-center gap-1">
        <CheckCircle2 className="h-3 w-3" /> {label} paid · ref {payout.reference}
        {payout.proofUrl && (
          <a href={payout.proofUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            receipt <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </li>
    );
  }
  if (payout.status === 'BATCHED') {
    return <li className="text-xs text-muted-foreground">{label} · in a payout batch (record it from Payouts → Batches)</li>;
  }
  // The bank account is checked by the API on submit; this panel does not load it.
  const target: PayoutActionTarget = {
    id: payout.id,
    amountNgn: payout.amountNgn,
    vendorId: payout.vendorId,
    partnerName: line.vendor?.name ?? 'the partner',
  };
  return (
    <li className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-medium text-amber-800">{label} due</span>
      <Button size="sm" className="h-7 text-xs" onClick={() => setMode('pay')}>Record payment</Button>
      <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setMode('cancel')}>Cancel</Button>
      <PayoutActionDialog target={mode ? target : null} mode={mode ?? 'pay'} onClose={() => setMode(null)} />
    </li>
  );
}

function Receipts({ data }: { data: OrderFulfilment }) {
  const review = useReviewReceipt(data.order.id);
  if (!data.receipts.length) return null;
  return (
    <div className="space-y-1.5">
      <p className={heading}>Receipts</p>
      {data.receipts.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-2 text-xs">
          <a href={r.imageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            {nairaLabel(r.amountNgn)} <ExternalLink className="h-3 w-3" />
          </a>
          <span className="text-muted-foreground">{when(r.createdAt)}{r.note ? ` · ${r.note}` : ''}</span>
          {r.status === 'SUBMITTED' ? (
            <>
              <Button size="sm" className="h-7 text-xs" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: true })}>Approve</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: false })}>Reject</Button>
            </>
          ) : (
            <span className={r.status === 'APPROVED' ? 'text-green-700' : 'text-red-700'}>{r.status.toLowerCase()}</span>
          )}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">Receipts are evidence of what was bought. Reviewing one records the check; it never pays anything.</p>
    </div>
  );
}

function Confirmation({ data }: { data: OrderFulfilment }) {
  const confirm = useConfirmRecipient(data.order.id);
  const [note, setNote] = useState('');
  const { order } = data;
  if (order.recipientConfirmedAt) {
    return (
      <p className="text-sm text-green-700 flex items-center gap-1.5">
        <CheckCircle2 className="h-4 w-4" /> Recipient confirmed {when(order.recipientConfirmedAt)}
        {order.recipientConfirmedVia === 'ADMIN' ? ' (by admin)' : ' (code)'}
      </p>
    );
  }
  if (!['PROCESSING', 'SHIPPED', 'DELIVERED'].includes(order.status)) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-sm">
        Recipient has not confirmed.{' '}
        {data.requireRecipientConfirmation && order.status !== 'DELIVERED' && <span className="text-amber-700">Settings require it before the partner can mark it delivered.</span>}
      </p>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <FloatingInput
            id="recipient-confirm-note"
            label="How did they confirm?"
            hint="For example: called Ada on 0803…, she has it."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <Button size="sm" variant="outline" className="h-12" disabled={note.trim().length < 10 || confirm.isPending} onClick={() => confirm.mutate(note.trim())}>
          Confirm on their word
        </Button>
      </div>
    </div>
  );
}

function Timeline({ data }: { data: OrderFulfilment }) {
  if (!data.timeline.length) return null;
  return (
    <div>
      <p className={heading}>Timeline</p>
      <ol className="mt-1.5 space-y-1 text-xs">
        {data.timeline.map((e) => (
          <li key={e.id} className="flex gap-2">
            <span className="text-muted-foreground w-28 shrink-0">{when(e.createdAt)}</span>
            <span>{EVENT_LABELS[e.kind] ?? e.kind}{e.role ? ` · ${ROLE_LABELS[e.role]}` : ''}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** One rating per partner who worked on the delivered order. Re-rating replaces it. */
function Ratings({ data }: { data: OrderFulfilment }) {
  const partners = new Map<string, string>();
  for (const l of data.lines) if (l.vendor) partners.set(l.vendor.id, l.vendor.name);
  if (!partners.size) return null;
  return (
    <div className="space-y-2">
      <p className={heading}>Rate the partner</p>
      {[...partners].map(([id, name]) => (
        <RatingForm key={id} orderId={data.order.id} vendorId={id} name={name} existing={data.ratings.find((r) => r.vendorId === id)} />
      ))}
    </div>
  );
}

function RatingForm({ orderId, vendorId, name, existing }: { orderId: string; vendorId: string; name: string; existing?: OrderFulfilment['ratings'][number] }) {
  const rate = useRatePartner(orderId);
  const [scores, setScores] = useState({
    punctuality: existing?.punctuality ?? 0,
    quality: existing?.quality ?? 0,
    communication: existing?.communication ?? 0,
    // Used the Luvngift packaging as briefed.
    packaging: existing?.packaging ?? 0,
  });
  const ready = Object.values(scores).every((v) => v >= 1);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-medium w-32 truncate">{name}</span>
      {(Object.keys(scores) as (keyof typeof scores)[]).map((k) => (
        <select key={k} className={`${SELECT} h-7 text-xs`} value={scores[k]} onChange={(e) => setScores({ ...scores, [k]: Number(e.target.value) })} aria-label={k}>
          <option value={0}>{k}</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{k} {n}</option>)}
        </select>
      ))}
      <Button size="sm" className="h-7 text-xs gap-1" disabled={!ready || rate.isPending} onClick={() => rate.mutate({ vendorId, ...scores })}>
        <Star className="h-3 w-3" /> {existing ? 'Update' : 'Rate'}
      </Button>
    </div>
  );
}

/**
 * Money in (what the buyer paid, less refunds) and out (what the partner is
 * owed). The margin is an estimate in CA$ at the latest CAD funding rate and
 * leaves out card fees, which are not recorded: a guide, not accounts.
 */
export function OrderMoney({ orderId }: { orderId: string }) {
  const { data } = useOrderMoney(orderId);
  if (!data) return null;
  const { moneyIn, moneyOut, estimate } = data;
  const signed = (kobo: number) => `${kobo < 0 ? '−' : ''}${nairaLabel(Math.abs(kobo))}`;
  return (
    <div className="space-y-1.5 text-xs">
      <SplitTable split={data.split} />
      <p className={heading}>Money in and out</p>
      <p>
        In: {formatMoney(moneyIn.totalMinor, moneyIn.currency)}
        {moneyIn.refundedMinor > 0 && ` less ${formatMoney(moneyIn.refundedMinor, moneyIn.currency)} refunded`}
        {moneyIn.paymentStatus ? ` · payment ${moneyIn.paymentStatus.toLowerCase()}` : ' · no payment'}
      </p>
      <p>
        Out: partner owed {nairaLabel(moneyOut.owedNgn)} · paid {nairaLabel(moneyOut.paidNgn)}
        {moneyOut.batchedNgn > 0 && ` · in a batch ${nairaLabel(moneyOut.batchedNgn)}`}
        {moneyOut.dueNgn > 0 && ` · due ${nairaLabel(moneyOut.dueNgn)}`}
        {moneyOut.adjustmentsNgn !== 0 && ` · adjustments ${signed(moneyOut.adjustmentsNgn)}`}
      </p>
      {estimate ? (
        <p>
          Estimated margin <strong className={estimate.marginCadCents < 0 ? 'text-red-700' : ''}>{formatMoney(estimate.marginCadCents, 'CAD')}</strong>{' '}
          <span className="text-muted-foreground">
            ({formatMoney(estimate.netInCadCents, 'CAD')} in, {formatMoney(estimate.partnerCostCadCents, 'CAD')} partner cost at ₦
            {estimate.fundingRate.toFixed(2)}/CA$ from {estimate.fundingDate}; card fees not included)
          </span>
        </p>
      ) : (
        <p className="text-muted-foreground">No margin estimate: it needs a paid order and a CAD funding record (Payouts → Reports).</p>
      )}
    </div>
  );
}

/**
 * Who gets what from this order, at today's rate. Works before a partner is
 * assigned. The card fee is the Settings estimate and packaging is the
 * bundle's or plan's current figure: neither is stored on the order.
 */
function SplitTable({ split }: { split: OrderSplitView }) {
  const cur = split.currency;
  const cell = (minor: number | null, ngn?: number | null) =>
    minor === null ? '—' : `${formatMoney(minor, cur)}${ngn ? ` (${nairaLabel(ngn)})` : ''}`;
  const keeps = split.luvngiftKeepsMinor;
  const rows: [string, string, boolean?][] = [
    ['Buyer paid', formatMoney(split.buyerPaidMinor, cur)],
    [`Card fees (est. ${split.cardFeePercent}%)`, formatMoney(split.cardFeeMinor, cur)],
    ['Partner', split.partnerNgn === null ? 'Not set yet' : cell(split.partnerMinor, split.partnerNgn)],
    ['Packaging', cell(split.packagingMinor, split.packagingNgn)],
    ['Luvngift keeps', keeps === null ? 'No rate today' : formatMoney(keeps, cur), keeps !== null && keeps < 0],
  ];
  return (
    <div className="space-y-1">
      <p className={heading}>Who gets what</p>
      <table className="text-xs">
        <tbody>
          {rows.map(([label, value, loss]) => (
            <tr key={label}>
              <td className="pr-4 py-0.5 text-muted-foreground">{label}</td>
              <td className={`py-0.5 font-medium ${loss ? 'text-red-700' : ''}`}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted-foreground">Naira at today&apos;s rate. Card fees are an estimate; the real Stripe fee is not recorded.</p>
    </div>
  );
}

/**
 * Puts the order's payouts right: gives its partner any line they do not hold
 * and, once delivered, makes due whatever they are still owed. For an order
 * fixed after the fact (amount set or partner changed after delivery). Safe to
 * press twice: it only adds what is missing.
 */
function RecalculatePayouts({ data }: { data: OrderFulfilment }) {
  const recalc = useRecalculatePayouts(data.order.id);
  if (!data.lines.length || !data.order.leadVendorId || ['CANCELLED', 'REFUNDED'].includes(data.order.status)) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={recalc.isPending} onClick={() => recalc.mutate()}>
        Recalculate payouts
      </Button>
      <span>If a delivered order shows nothing owed, this makes due what its partner is missing.</span>
    </div>
  );
}
