'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatMoney, type OpsCustomRequest } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useOpsCustomRequests } from '@/hooks/use-ops';
import { Pager, formatDate } from '@/components/ops/ops-ui';
import { QUOTE_STATUS_LABELS, requestTitle } from './custom-request-ui';

/**
 * Custom gift requests. The Head of Partner Network proposes what the goods
 * would cost a partner; head office prices and sends the quote.
 */
export default function OpsCustomRequestsPage() {
  const [scope, setScope] = useState<'open' | 'all'>('open');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useOpsCustomRequests(scope, page);
  const rows = data?.data ?? [];
  const pick = (s: 'open' | 'all') => {
    setScope(s);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Custom requests</h1>
        <p className="text-muted-foreground text-sm">
          Propose what the goods would cost a partner in naira. Head office prices the quote and sends it to the customer.
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant={scope === 'open' ? 'default' : 'outline'} onClick={() => pick('open')}>Needs a cost</Button>
        <Button size="sm" variant={scope === 'all' ? 'default' : 'outline'} onClick={() => pick('all')}>All</Button>
      </div>
      {isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center">
          {scope === 'open' ? 'No custom requests are waiting for a cost.' : 'No custom requests yet.'}
        </p>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((r) => (
              <RequestRow key={r.id} r={r} />
            ))}
          </CardContent>
        </Card>
      )}
      {data && <Pager page={page} totalPages={data.meta.totalPages} onPage={setPage} />}
    </div>
  );
}

function RequestRow({ r }: { r: OpsCustomRequest }) {
  return (
    <Link href={`/ops/custom-requests/${r.id}`} className="hover:bg-muted/50 flex flex-wrap items-center justify-between gap-2 px-6 py-4">
      <div className="min-w-0">
        <p className="font-medium">
          {r.reference} · {requestTitle(r.request)}
        </p>
        <p className="text-muted-foreground text-sm">
          {r.deliveryCity}, {r.deliveryState} · received {formatDate(r.createdAt)}
          {r.preferredDeliveryDate && ` · wanted by ${formatDate(r.preferredDeliveryDate)}`}
        </p>
      </div>
      <div className="text-right text-sm">
        <p>{QUOTE_STATUS_LABELS[r.quoteStatus]}</p>
        <p className="text-muted-foreground text-xs">
          {r.latestProposal ? `You proposed ${formatMoney(r.latestProposal.goodsNgn, 'NGN')}` : 'No cost proposed yet'}
        </p>
      </div>
    </Link>
  );
}
