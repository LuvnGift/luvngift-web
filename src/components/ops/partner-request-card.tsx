'use client';

import type { ReactNode } from 'react';
import { PARTNER_REQUEST_LABELS, describePartnerRequestChanges, type PartnerRequestView } from '@luvngift/shared';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/components/ops/ops-ui';

const STATUS_VARIANT = {
  PENDING: 'secondary',
  APPROVED: 'default',
  DECLINED: 'destructive',
  WITHDRAWN: 'outline',
} as const;

const STATUS_LABEL = { PENDING: 'Waiting for head office', APPROVED: 'Approved', DECLINED: 'Declined', WITHDRAWN: 'Withdrawn' } as const;

/**
 * One partner request, as both dashboards show it: what is asked, what it
 * would change against what is on file now, why, and the answer.
 */
export function PartnerRequestCard({
  request: r,
  showPartner = false,
  partnerHref,
  children,
}: {
  request: PartnerRequestView;
  showPartner?: boolean;
  partnerHref?: string;
  children?: ReactNode;
}) {
  const changes = describePartnerRequestChanges(r);
  return (
    <div className="space-y-2 rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {PARTNER_REQUEST_LABELS[r.kind]}
          {showPartner && (
            <>
              {' · '}
              {partnerHref ? <a href={partnerHref} className="underline">{r.partner.name}</a> : r.partner.name}
              <span className="text-muted-foreground font-normal"> ({r.partner.state})</span>
            </>
          )}
        </p>
        <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>
      </div>
      {changes.length > 0 && (
        <ul className="space-y-0.5">
          {changes.map((c) => <li key={c} className="font-medium">{c}</li>)}
        </ul>
      )}
      <p className="text-muted-foreground whitespace-pre-wrap">“{r.reason}”</p>
      <p className="text-muted-foreground text-xs">
        Asked by {r.requestedByName} · {formatDateTime(r.createdAt)}
        {r.decidedAt && r.status !== 'WITHDRAWN' && ` · ${STATUS_LABEL[r.status]} by ${r.decidedByName ?? 'head office'} ${formatDateTime(r.decidedAt)}`}
        {r.decidedAt && r.status === 'WITHDRAWN' && ` · withdrawn ${formatDateTime(r.decidedAt)}`}
      </p>
      {r.decisionNote && <p className="rounded bg-muted px-3 py-2 whitespace-pre-wrap">{r.decisionNote}</p>}
      {r.problem && <p className="text-amber-700">{r.problem}</p>}
      {children}
    </div>
  );
}
