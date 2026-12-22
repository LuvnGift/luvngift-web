'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { CUSTOM_COST_NOTE_MAX, formatMoney, proposeCustomCostSchema, type OpsCustomRequestDetail } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { useOpsCustomRequest, useProposeCustomCost } from '@/hooks/use-ops';
import { formatDate, formatDateTime } from '@/components/ops/ops-ui';
import { QUOTE_STATUS_LABELS, requestTitle } from '../custom-request-ui';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[140px_1fr] gap-2 py-1 text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="min-w-0 break-words">{children}</span>
  </div>
);

export default function OpsCustomRequestPage() {
  const { id } = useParams<{ id: string }>();
  const { data: r, isLoading } = useOpsCustomRequest(id);

  if (isLoading) return <Spinner />;
  if (!r) return <p className="text-muted-foreground py-8 text-center">Request not found.</p>;

  return (
    <div className="space-y-4">
      <Link href="/ops/custom-requests" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ArrowLeft className="h-4 w-4" /> Custom requests
      </Link>
      <div>
        <h1 className="text-2xl font-bold">
          {r.reference} · {requestTitle(r.request)}
        </h1>
        <p className="text-muted-foreground text-sm">{QUOTE_STATUS_LABELS[r.quoteStatus]}</p>
      </div>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <Row label="Deliver to">{r.deliveryCity}, {r.deliveryState}</Row>
          <Row label="Wanted by">{r.preferredDeliveryDate ? formatDate(r.preferredDeliveryDate) : 'No date given'}</Row>
          <Row label="Received">{formatDateTime(r.createdAt)}</Row>
          <pre className="bg-muted/50 whitespace-pre-wrap rounded-md p-3 font-sans text-sm">{r.request}</pre>
        </CardContent>
      </Card>

      {r.latestProposal && (
        <Card>
          <CardContent className="space-y-1 pt-6 text-sm">
            <p className="font-medium">Current cost: {formatMoney(r.latestProposal.goodsNgn, 'NGN')}</p>
            <p className="text-muted-foreground text-xs">
              By {r.latestProposal.createdByName} · {formatDateTime(r.latestProposal.createdAt)}
              {r.latestProposal.suggestedPartner && ` · suggested ${r.latestProposal.suggestedPartner.name}`}
            </p>
            {r.latestProposal.note && <p className="whitespace-pre-wrap">{r.latestProposal.note}</p>}
          </CardContent>
        </Card>
      )}

      {r.proposalBlock ? (
        <p className="text-muted-foreground text-sm">{r.proposalBlock}</p>
      ) : (
        <ProposeForm request={r} />
      )}
    </div>
  );
}

function ProposeForm({ request }: { request: OpsCustomRequestDetail }) {
  const propose = useProposeCustomCost(request.id);
  const [goods, setGoods] = useState('');
  const [note, setNote] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const parsed = proposeCustomCostSchema.safeParse({
      goodsNgn: Math.round(Number(goods.replace(/,/g, '')) * 100) || 0,
      note: note.trim() || undefined,
      suggestedVendorId: partnerId || undefined,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the cost');
    setError(null);
    await propose.mutateAsync(parsed.data);
    setGoods('');
    setNote('');
    setPartnerId('');
  };

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div>
          <p className="font-medium">{request.latestProposal ? 'Propose a new cost' : 'Propose the cost of the goods'}</p>
          <p className="text-muted-foreground text-sm">
            What a partner in {request.deliveryState} would spend buying these goods, in naira. Leave out the delivery fee and
            packaging: they are added by head office. {request.latestProposal && 'This replaces the current cost.'}
          </p>
        </div>
        <div className="w-56">
          <FloatingInput
            id="goods-ngn"
            label="Cost of goods (₦)"
            inputMode="decimal"
            value={goods}
            onChange={(e) => setGoods(e.target.value)}
            error={error ?? undefined}
          />
        </div>
        <FloatingSelect id="partner" label="Partner who could do it (optional)" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
          <option value="">No suggestion</option>
          {request.partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </FloatingSelect>
        {request.partners.length === 0 && (
          <p className="text-xs text-amber-700">No approved partner covers {request.deliveryState} yet.</p>
        )}
        <FloatingTextarea
          id="cost-note"
          label="Note for head office (optional)"
          rows={3}
          maxLength={CUSTOM_COST_NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          note="Where the prices came from, what could be swapped, anything that affects the quote."
        />
        <Button onClick={submit} disabled={propose.isPending}>
          {propose.isPending ? 'Sending…' : 'Send to head office'}
        </Button>
      </CardContent>
    </Card>
  );
}
