'use client';

import { useState } from 'react';
import {
  NIGERIAN_STATES,
  PARTNER_ACTIVATION_REASON_MIN,
  PARTNER_REQUEST_REASON_MAX,
  StaffPermission,
  createPartnerRequestSchema,
  partnerActivationProblem,
  partnerRequestProblem,
  type CreatePartnerRequestInput,
  type OpsPartnerDetail,
  type PartnerRequestKind,
} from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useOpsCan } from '@/components/ops/ops-ui';
import { PartnerRequestCard } from '@/components/ops/partner-request-card';
import {
  useCreatePartnerRequest,
  useOpsPartnerRequests,
  useOpsSetPartnerActive,
  useWithdrawPartnerRequest,
} from '@/hooks/use-partner-requests';

type Mode = PartnerRequestKind | 'ACTIVATION' | null;

const firstError = (result: ReturnType<typeof createPartnerRequestSchema.safeParse>) =>
  result.success ? null : result.error.issues[0]?.message ?? 'Check the form';

/** The form for one request kind. Everything is checked with the shared schema before it is sent. */
function RequestForm({ partner, kind, onDone }: { partner: OpsPartnerDetail; kind: PartnerRequestKind; onDone: () => void }) {
  const create = useCreatePartnerRequest(partner.id);
  const [reason, setReason] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [states, setStates] = useState<string[]>(partner.states);

  const input = (
    kind === 'CONTACT_CHANGE'
      ? { kind, reason, contactName: contactName || undefined, email: email || undefined, phone: phone || undefined }
      : kind === 'COVERAGE_CHANGE'
        ? { kind, reason, states }
        : { kind, reason }
  ) as CreatePartnerRequestInput;
  const parsed = createPartnerRequestSchema.safeParse(input);
  const error = reason.trim() ? firstError(parsed) : null;
  const toggle = (s: string) => setStates((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <div className="space-y-3 rounded-lg border p-4">
      {kind === 'CONTACT_CHANGE' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1"><Label>New contact name</Label><Input value={contactName} placeholder={partner.contactName ?? ''} onChange={(e) => setContactName(e.target.value)} /></div>
          <div className="space-y-1"><Label>New email</Label><Input type="email" value={email} placeholder={partner.email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1"><Label>New phone</Label><Input type="tel" value={phone} placeholder={partner.phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <p className="text-muted-foreground text-xs sm:col-span-3">
            Fill in only what changes. Bank-details links go to these contacts, so head office confirms with a security code before applying it.
          </p>
        </div>
      )}
      {kind === 'COVERAGE_CHANGE' && (
        <div className="space-y-1">
          <Label>States they deliver to ({states.length})</Label>
          <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto rounded border p-2 text-sm sm:grid-cols-3">
            {NIGERIAN_STATES.map((s) => (
              <label key={s} className="flex items-center gap-2">
                <input type="checkbox" checked={states.includes(s)} onChange={() => toggle(s)} /> {s}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-1">
        <Label>Why</Label>
        <Textarea
          rows={3}
          maxLength={PARTNER_REQUEST_REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={
            kind === 'APPROVE_APPLICATION'
              ? 'What you checked and why they are ready'
              : kind === 'REJECT_APPLICATION'
                ? 'What you found'
                : 'What changed, and how you confirmed it with the partner'
          }
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" disabled={!parsed.success || create.isPending} onClick={() => create.mutate(input, { onSuccess: onDone })}>
          Send to head office
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}

function ActivationForm({ partner, onDone }: { partner: OpsPartnerDetail; onDone: () => void }) {
  const setActive = useOpsSetPartnerActive(partner.id);
  const [reason, setReason] = useState('');
  const next = !partner.isActive;
  const ok = reason.trim().length >= PARTNER_ACTIVATION_REASON_MIN;
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm">
        {next
          ? 'Reinstating puts them back on the list of partners head office can assign.'
          : 'Deactivating takes them off the list of partners head office can assign. Orders they already hold stay with them until head office reassigns them.'}{' '}
        The partner is emailed and head office is told.
      </p>
      <Textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why (the partner sees this)" />
      <div className="flex gap-2">
        <Button size="sm" variant={next ? 'default' : 'destructive'} disabled={!ok || setActive.isPending}
          onClick={() => setActive.mutate({ isActive: next, reason: reason.trim() }, { onSuccess: onDone })}>
          {next ? 'Reinstate partner' : 'Deactivate partner'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}

/**
 * What the Head of Partner Network can ask for or do about a partner. Approving
 * an applicant, contact changes and coverage changes go to head office; switching
 * an approved partner off or on is done here directly.
 */
export function PartnerRequestsPanel({ partner }: { partner: OpsPartnerDetail }) {
  const canRequest = useOpsCan(StaffPermission.PARTNER_RECRUIT);
  const canActivate = useOpsCan(StaffPermission.PARTNER_ACTIVATION);
  const { data, isLoading } = useOpsPartnerRequests({ page: 1, vendorId: partner.id });
  const withdraw = useWithdrawPartnerRequest();
  const [mode, setMode] = useState<Mode>(null);

  const requests = data?.data ?? [];
  const open = (kind: PartnerRequestKind) => requests.some((r) => r.kind === kind && r.status === 'PENDING');
  const can = (kind: PartnerRequestKind) => canRequest && !open(kind) && !partnerRequestProblem(kind, partner);
  const applicant = partner.status === 'PENDING';
  const vettingDone = partner.vetting.passed >= partner.vetting.required;
  const activationOk = canActivate && !partnerActivationProblem(partner, !partner.isActive);

  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <h2 className="font-semibold">Decisions</h2>
        {applicant && (
          <p className="text-muted-foreground text-sm">
            {vettingDone
              ? 'Vetting is complete. Recommend a decision; head office approves it.'
              : 'Finish the required vetting checks before recommending approval. Head office cannot approve until they pass.'}
          </p>
        )}
        {mode === null && (
          <div className="flex flex-wrap gap-2">
            {applicant && can('APPROVE_APPLICATION') && (
              <Button size="sm" disabled={!vettingDone} onClick={() => setMode('APPROVE_APPLICATION')}>Recommend approval</Button>
            )}
            {applicant && can('REJECT_APPLICATION') && (
              <Button size="sm" variant="outline" onClick={() => setMode('REJECT_APPLICATION')}>Recommend rejection</Button>
            )}
            {can('CONTACT_CHANGE') && <Button size="sm" variant="outline" onClick={() => setMode('CONTACT_CHANGE')}>Request contact change</Button>}
            {can('COVERAGE_CHANGE') && <Button size="sm" variant="outline" onClick={() => setMode('COVERAGE_CHANGE')}>Request coverage change</Button>}
            {activationOk && (
              <Button size="sm" variant={partner.isActive ? 'destructive' : 'default'} onClick={() => setMode('ACTIVATION')}>
                {partner.isActive ? 'Deactivate' : 'Reinstate'}
              </Button>
            )}
          </div>
        )}
        {mode === 'ACTIVATION' && <ActivationForm partner={partner} onDone={() => setMode(null)} />}
        {mode && mode !== 'ACTIVATION' && <RequestForm partner={partner} kind={mode} onDone={() => setMode(null)} />}

        {isLoading ? (
          <Spinner />
        ) : requests.length === 0 ? (
          <p className="text-muted-foreground text-sm">No requests yet.</p>
        ) : (
          <div className="space-y-2">
            {requests.map((r) => (
              <PartnerRequestCard key={r.id} request={r}>
                {r.status === 'PENDING' && canRequest && (
                  <Button size="sm" variant="ghost" disabled={withdraw.isPending} onClick={() => withdraw.mutate(r.id)}>
                    Withdraw
                  </Button>
                )}
              </PartnerRequestCard>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
