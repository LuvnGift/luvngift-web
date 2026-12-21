'use client';

import { useState } from 'react';
import { Send, Tag, Wallet } from 'lucide-react';
import {
  useAdminOrderConversation,
  useAdminSendOrderMessage,
  useSendQuote,
} from '@/hooks/use-admin';
import { useOrderLive } from '@/hooks/use-order-live';
import { ConversationThread } from '@/components/orders/conversation-thread';
import { Button } from '@/components/ui/button';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { fieldErrors, quoteFormSchema, toMinorUnits } from '@/lib/admin-schemas';
import { ADMIN_STAGE } from '@/lib/custom-orders';
import {
  MESSAGE_MAX,
  QUOTABLE_STATUSES,
  customOrderStatusBlock as sharedStatusBlock,
  formatMoney,
  taxOn,
  type AdminCostProposal,
  type CustomOrderQuote,
  type OrderConversation,
  type QuoteStatus,
} from '@luvngift/shared';

/**
 * Ops' side of a custom gift request: clarify with the customer, then quote.
 *
 *   needs quote → (messages) → quote → accepted → paid → assign vendor
 *                                    → changes requested → revised quote ↗
 *
 * Vendor assignment is refused by the API until the quote is accepted AND paid;
 * `customOrderVendorBlock` below explains why when it is.
 */

interface Props {
  order: {
    id: string;
    status: string;
    currency: string;
    quoteStatus: QuoteStatus;
  };
  /** Opens the order's status dialog preselected to this status. */
  onChangeStatus?: (status: string) => void;
}

// Where a (new) quote can be sent from: the API's own list (@luvngift/shared).
const QUOTABLE: readonly QuoteStatus[] = QUOTABLE_STATUSES;

export function CustomOrderSection({ order, onChangeStatus }: Props) {
  const { data: conversation, isLoading } = useAdminOrderConversation(order.id);
  useOrderLive(order.id, [['admin', 'orders']]);

  if (isLoading || !conversation) {
    return <div className="flex justify-center py-6"><Spinner /></div>;
  }

  const stage = ADMIN_STAGE[conversation.quoteStatus];
  const canQuote = order.status === 'PENDING' && QUOTABLE.includes(conversation.quoteStatus);
  const closed = order.status === 'CANCELLED' || order.status === 'REFUNDED';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">
          Custom request — conversation
        </p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stage.className}`}>
          {stage.label}
        </span>
      </div>

      <div className="max-h-80 overflow-y-auto rounded-md border p-3">
        <ConversationThread conversation={conversation} viewer="ADMIN" />
      </div>

      {!closed && <AdminComposer orderId={order.id} />}
      {!canQuote && conversation.costProposal && <CostProposalCard proposal={conversation.costProposal} />}
      {canQuote && <QuoteForm order={order} conversation={conversation} />}
      {onChangeStatus && <RequestStatusActions status={order.status} onChangeStatus={onChangeStatus} />}
    </div>
  );
}

/**
 * The two status changes ops actually needs on a custom request, in plain
 * words, right where the request is worked on. Both open the ordinary status
 * dialog preselected, so the API's guards and the customer email still apply.
 */
function RequestStatusActions({
  status,
  onChangeStatus,
}: {
  status: string;
  onChangeStatus: (status: string) => void;
}) {
  if (status === 'PENDING') {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border border-dashed p-3">
        <p className="text-xs text-muted-foreground">Not going ahead with this request?</p>
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          onClick={() => onChangeStatus('CANCELLED')}
        >
          Cancel request
        </Button>
      </div>
    );
  }
  if (status === 'CANCELLED') {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border border-dashed p-3">
        <p className="text-xs text-muted-foreground">Want to make the customer another offer?</p>
        <Button size="sm" variant="outline" onClick={() => onChangeStatus('PENDING')}>
          Reopen request
        </Button>
      </div>
    );
  }
  return null;
}

function quoteFormTitle(conversation: OrderConversation, replacing: boolean): string {
  if (replacing) return 'Replace the quote the customer has not answered yet';
  if (conversation.quoteStatus === 'DECLINED') {
    return 'The customer declined — send a new quote, or cancel the order with the Status button';
  }
  return conversation.quotes.length ? 'Send a revised quote' : 'Send a quote';
}

/** Why a custom order cannot be moved to `status` (the rule the API enforces, from @luvngift/shared). */
export function customOrderStatusBlock(
  order: { quoteStatus?: QuoteStatus | null; payment?: { status: string } | null },
  status: string,
): string | null {
  return sharedStatusBlock({ quoteStatus: order.quoteStatus, paymentStatus: order.payment?.status ?? null }, status);
}


function AdminComposer({ orderId }: { orderId: string }) {
  const send = useAdminSendOrderMessage(orderId);
  const [body, setBody] = useState('');

  return (
    <div className="space-y-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={MESSAGE_MAX}
        rows={2}
        placeholder="Ask the customer a question — they are emailed and can reply on their order page."
      />
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={send.isPending || !body.trim()}
          onClick={() => send.mutate(body.trim(), { onSuccess: () => setBody('') })}
        >
          <Send className="h-3.5 w-3.5" /> Send message
        </Button>
      </div>
    </div>
  );
}

function initialValues(conversation: OrderConversation) {
  const last: CustomOrderQuote | undefined = conversation.quotes[conversation.quotes.length - 1];
  return {
    priceMajor: last ? (last.subtotal / 100).toFixed(2) : '',
    scope: last?.scope ?? '',
    note: '',
    // A revision after the customer pushed back is usually the last offer.
    isFinal: conversation.quoteStatus === 'CHANGES_REQUESTED',
  };
}

function QuoteForm({
  order,
  conversation,
}: {
  order: Props['order'];
  conversation: OrderConversation;
}) {
  const sendQuote = useSendQuote(order.id);
  const [values, setValues] = useState(() => initialValues(conversation));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<typeof values>) => setValues((v) => ({ ...v, ...patch }));

  const replacing = conversation.quoteStatus === 'QUOTED';
  const submit = () => {
    const parsed = quoteFormSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    sendQuote.mutate({
      subtotal: toMinorUnits(parsed.data.priceMajor),
      scope: parsed.data.scope,
      note: parsed.data.note || undefined,
      isFinal: parsed.data.isFinal,
    });
  };

  return (
    <div className="space-y-3 rounded-md border border-purple-200 bg-purple-50/50 p-3">
      <p className="text-sm font-medium flex items-center gap-1.5">
        <Tag className="h-4 w-4" />
        {quoteFormTitle(conversation, replacing)}
      </p>
      {conversation.costProposal && (
        <CostProposalCard
          proposal={conversation.costProposal}
          onUse={(subtotal) => set({ priceMajor: (subtotal / 100).toFixed(2) })}
        />
      )}
      <FloatingInput
        id="quote-price"
        label={`Price before tax (${order.currency})`}
        inputMode="decimal"
        value={values.priceMajor}
        onChange={(e) => set({ priceMajor: e.target.value })}
        error={errors.priceMajor}
      />
      <FloatingTextarea
        id="quote-scope"
        label="What will be delivered"
        rows={4}
        value={values.scope}
        onChange={(e) => set({ scope: e.target.value })}
        note="Exactly what the customer is agreeing to. Once accepted, this is the vendor's brief."
        error={errors.scope}
      />
      <FloatingTextarea
        id="quote-note"
        label="Note to customer (optional)"
        rows={2}
        value={values.note}
        onChange={(e) => set({ note: e.target.value })}
        note="Assumptions, timing, anything they should know."
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={values.isFinal}
          onChange={(e) => set({ isFinal: e.target.checked })}
        />
        <span>
          Final quote
          <span className="block text-xs text-muted-foreground">
            The customer can accept or decline it, but not ask for further changes.
          </span>
        </span>
      </label>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{previewText(values.priceMajor, order.currency, conversation.tax)}</p>
        <Button size="sm" onClick={submit} disabled={sendQuote.isPending}>
          {sendQuote.isPending ? 'Sending…' : 'Send quote'}
        </Button>
      </div>
    </div>
  );
}

/**
 * What the customer will be asked to pay. Tax is added by the API exactly as on
 * a bundle order (by the buyer's province — only Canadian buyers are taxed), so
 * the preview applies the same rate rather than leaving the admin to guess.
 */
function previewText(
  priceMajor: string,
  currency: string,
  tax: OrderConversation['tax'],
): string {
  const rate = tax?.rate ?? 0;
  const subtotal = toMinorUnits(priceMajor);
  if (!(subtotal > 0)) {
    if (rate === 0) return 'No tax applies for this buyer.';
    return `${tax!.label} of ${Math.round(rate * 10000) / 100}% will be added.`;
  }
  if (rate === 0) return `Customer will see ${formatMoney(subtotal, currency)} (no tax for this buyer)`;
  const total = subtotal + taxOn(subtotal, rate);
  return `Customer will see ${formatMoney(total, currency)} incl. ${tax!.label}`;
}

const naira = (kobo: number) => formatMoney(kobo, 'NGN');

/**
 * The Head of Partner Network's cost of the goods, and the price it would make
 * on the same cost stack as a bundle (Settings defaults for packaging and
 * platform share, today's HIGH band fee and rate). A suggestion only: the
 * quote is still yours to send.
 */
function CostProposalCard({ proposal, onUse }: { proposal: AdminCostProposal; onUse?: (subtotal: number) => void }) {
  const price = proposal.suggestedSubtotal;
  return (
    <div className="space-y-1.5 rounded-md border bg-background p-3 text-sm">
      <p className="flex items-center gap-1.5 font-medium">
        <Wallet className="h-4 w-4" /> Goods cost proposed: {naira(proposal.goodsNgn)}
      </p>
      <p className="text-xs text-muted-foreground">
        By {proposal.createdByName} · {new Date(proposal.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
        {proposal.suggestedPartner && ` · suggests ${proposal.suggestedPartner.name}`}
      </p>
      {proposal.note && <p className="whitespace-pre-wrap text-xs">{proposal.note}</p>}
      {price !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-muted-foreground">
            At the Settings defaults this prices at {formatMoney(price, proposal.currency)} before tax.
          </p>
          {onUse && (
            <Button size="sm" variant="outline" onClick={() => onUse(price)}>
              Use this price
            </Button>
          )}
        </div>
      ) : (
        <p className="text-xs text-amber-700">No price could be worked out from it right now (exchange rate or settings). Price it by hand.</p>
      )}
    </div>
  );
}
