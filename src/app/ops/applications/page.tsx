'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useOpsPartners } from '@/hooks/use-ops';
import { useOpsPartnerRequests } from '@/hooks/use-partner-requests';
import { Pager, formatDate } from '@/components/ops/ops-ui';

/**
 * Businesses applying to be partners. The Head of Partner Network vets each
 * one and recommends a decision; head office approves it.
 */
export default function OpsApplicationsPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useOpsPartners({ page, status: 'PENDING' });
  // Which applicants already have a recommendation waiting with head office.
  const { data: open } = useOpsPartnerRequests({ page: 1, status: 'PENDING' });
  const waiting = new Set(
    (open?.data ?? [])
      .filter((r) => r.kind === 'APPROVE_APPLICATION' || r.kind === 'REJECT_APPLICATION')
      .map((r) => r.partner.id),
  );
  const rows = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Applications</h1>
        <p className="text-muted-foreground text-sm">
          Vet each business (address, interview, sample hamper), then recommend approval or rejection from its page.
        </p>
      </div>
      {isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center">No applications waiting.</p>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((p) => (
              <Link key={p.id} href={`/ops/partners/${p.id}`} className="hover:bg-muted/50 flex flex-wrap items-center justify-between gap-2 px-6 py-4">
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-muted-foreground text-sm">
                    {p.contactName ?? '—'} · {p.state} · covers {p.states.join(', ') || 'no states yet'}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p>Vetting {p.vetting.passed}/{p.vetting.required}</p>
                  <p className="text-muted-foreground text-xs">
                    {waiting.has(p.id) ? 'Recommendation sent' : p.vetting.passed >= p.vetting.required ? 'Ready to recommend' : 'Vetting in progress'}
                  </p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
      {data && <Pager page={page} totalPages={data.meta.totalPages} onPage={setPage} />}
    </div>
  );
}
