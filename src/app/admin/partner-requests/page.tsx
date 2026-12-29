'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PARTNER_DECISION_NOTE_MAX, type PartnerRequestStatus, type PartnerRequestView } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { Pager } from '@/components/ops/ops-ui';
import { PartnerRequestCard } from '@/components/ops/partner-request-card';
import { useAdminPartnerRequests, useDecidePartnerRequest } from '@/hooks/use-partner-requests';

const TABS: { label: string; status?: PartnerRequestStatus }[] = [
  { label: 'Needs a decision', status: 'PENDING' },
  { label: 'Approved', status: 'APPROVED' },
  { label: 'Declined', status: 'DECLINED' },
  { label: 'Withdrawn', status: 'WITHDRAWN' },
];

/** Approve or decline one request. A contact change asks for a 2FA code, like editing the contacts directly. */
function Decision({ request }: { request: PartnerRequestView }) {
  const decide = useDecidePartnerRequest();
  const [note, setNote] = useState('');
  const [code, setCode] = useState('');
  const needsCode = request.kind === 'CONTACT_CHANGE';
  const codeOk = !needsCode || /^\d{6}$/.test(code);

  const send = (decision: 'APPROVE' | 'DECLINE') =>
    decide.mutate({
      id: request.id,
      decision,
      note: note.trim() || undefined,
      totpCode: decision === 'APPROVE' && needsCode ? code : undefined,
    });

  return (
    <div className="space-y-2 border-t pt-3">
      <Textarea
        rows={2}
        maxLength={PARTNER_DECISION_NOTE_MAX}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note to the requester (optional)"
      />
      {needsCode && (
        <Input
          className="w-48"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          placeholder="6-digit code to approve"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!!request.problem || !codeOk || decide.isPending} onClick={() => send('APPROVE')}>
          Approve
        </Button>
        <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => send('DECLINE')}>
          Decline
        </Button>
      </div>
      {request.kind === 'APPROVE_APPLICATION' && (
        <p className="text-muted-foreground text-xs">
          Approving makes them a partner and emails them the link to enter their bank details.
        </p>
      )}
    </div>
  );
}

function Inbox() {
  const focus = useSearchParams().get('request');
  const [tab, setTab] = useState(0);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useAdminPartnerRequests({ page, status: TABS[tab].status });
  const rows = data?.data ?? [];
  // An alert email links here with ?request=: show that one first.
  const ordered = focus ? [...rows.filter((r) => r.id === focus), ...rows.filter((r) => r.id !== focus)] : rows;

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Partner requests</h1>
        <p className="text-muted-foreground text-sm">
          What the Head of Partner Network asks you to decide. Approving applies the change at once.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t, i) => (
          <Button key={t.label} size="sm" variant={i === tab ? 'default' : 'outline'} onClick={() => { setTab(i); setPage(1); }}>
            {t.label}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Spinner />
      ) : ordered.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {ordered.map((r) => (
            <div key={r.id} className={r.id === focus ? 'ring-primary rounded-lg ring-2' : undefined}>
              <PartnerRequestCard request={r} showPartner partnerHref={`/admin/vendors/${r.partner.id}`}>
                {r.status === 'PENDING' && <Decision request={r} />}
              </PartnerRequestCard>
            </div>
          ))}
        </div>
      )}
      {data && <Pager page={page} totalPages={data.meta.totalPages} onPage={setPage} />}
    </div>
  );
}

export default function AdminPartnerRequestsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Inbox />
    </Suspense>
  );
}
