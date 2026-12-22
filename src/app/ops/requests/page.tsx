'use client';

import { useState } from 'react';
import type { PartnerRequestStatus } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Pager } from '@/components/ops/ops-ui';
import { PartnerRequestCard } from '@/components/ops/partner-request-card';
import { useOpsPartnerRequests } from '@/hooks/use-partner-requests';

const TABS: { label: string; status?: PartnerRequestStatus }[] = [
  { label: 'Waiting', status: 'PENDING' },
  { label: 'Approved', status: 'APPROVED' },
  { label: 'Declined', status: 'DECLINED' },
  { label: 'All' },
];

/** Everything sent to head office for a decision, and the answers. */
export default function OpsRequestsPage() {
  const [tab, setTab] = useState(0);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useOpsPartnerRequests({ page, status: TABS[tab].status });
  const rows = data?.data ?? [];

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Requests to head office</h1>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t, i) => (
          <Button key={t.label} size="sm" variant={i === tab ? 'default' : 'outline'} onClick={() => { setTab(i); setPage(1); }}>
            {t.label}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center">Nothing here.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => <PartnerRequestCard key={r.id} request={r} showPartner partnerHref={`/ops/partners/${r.partner.id}`} />)}
        </div>
      )}
      {data && <Pager page={page} totalPages={data.meta.totalPages} onPage={setPage} />}
    </div>
  );
}
