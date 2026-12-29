'use client';

import { useState } from 'react';
import { STAFF_COMMISSION_MAX_NGN, currentLagosMonth, formatMoney, recordCommissionPaymentSchema, type AdminCommissionMonth } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FloatingInput } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { TotpField } from '@/components/admin/payout-action-dialog';
import { useAdminCommission, useRecordCommissionPayment, useSetCommissionRate } from '@/hooks/use-commission';
import { CommissionLines, monthLabel } from '@/components/commission/commission-lines';

type Statement = AdminCommissionMonth['statements'][number];

/**
 * Staff commission: a fixed naira amount per delivered order (Head of Partner
 * Network). Set each person's rate, read the month, and record the payment
 * once the money has moved. Rates and payments need a 2FA code.
 */
export default function AdminStaffCommissionPage() {
  const [month, setMonth] = useState(currentLagosMonth());
  const { data, isLoading } = useAdminCommission(month);
  const [rateFor, setRateFor] = useState<Statement | null>(null);
  const [payFor, setPayFor] = useState<Statement | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Staff commission</h1>
          <p className="text-muted-foreground text-sm">
            A fixed amount per delivered order. A refund or cancellation takes it back; after a month is paid, that shows as a
            negative line in a later month.
          </p>
        </div>
        <input
          type="month"
          className="rounded-md border px-3 py-2 text-sm"
          value={month}
          max={currentLagosMonth()}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      </div>

      {isLoading || !data ? (
        <Spinner />
      ) : data.statements.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center">No staff accounts yet. Grant access on Admin access.</p>
      ) : (
        data.statements.map((s) => (
          <Card key={s.staff.id}>
            <CardContent className="space-y-3 pt-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{s.staff.name}</p>
                  <p className="text-muted-foreground text-sm">
                    {s.staff.title ?? 'Staff'} · {s.staff.email} · {s.rateNgn > 0 ? `${formatMoney(s.rateNgn, 'NGN')} per delivery` : 'no rate set'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setRateFor(s)}>Change rate</Button>
                  <Button size="sm" disabled={!!s.paymentProblem} title={s.paymentProblem ?? undefined} onClick={() => setPayFor(s)}>
                    Record payment
                  </Button>
                </div>
              </div>
              <p className="text-sm font-medium">{monthLabel(s.month)} · {s.deliveries} delivered</p>
              <CommissionLines statement={s} orderHref={(id) => `/admin/orders?order=${id}`} />
              {s.paymentProblem && !s.payment && <p className="text-xs text-muted-foreground">{s.paymentProblem}</p>}
            </CardContent>
          </Card>
        ))
      )}

      <RateDialog target={rateFor} onClose={() => setRateFor(null)} />
      <PayDialog target={payFor} onClose={() => setPayFor(null)} />
    </div>
  );
}

function RateDialog({ target, onClose }: { target: Statement | null; onClose: () => void }) {
  const save = useSetCommissionRate();
  const [value, setValue] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const amountNgn = Math.round(Number(value.replace(/,/g, '')) * 100);
  const valid = value !== '' && Number.isFinite(amountNgn) && amountNgn >= 0 && amountNgn <= STAFF_COMMISSION_MAX_NGN;
  const close = () => {
    setValue('');
    setTotpCode('');
    onClose();
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md">
        {target && (
          <>
            <DialogHeader>
              <DialogTitle>Commission for {target.staff.name}</DialogTitle>
              <DialogDescription>
                Currently {formatMoney(target.rateNgn, 'NGN')} per delivered order. A new rate applies to deliveries from now on;
                deliveries already counted keep their amount. 0 stops commission.
              </DialogDescription>
            </DialogHeader>
            <FloatingInput id="rate" label="Per delivered order (₦)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
            <TotpField value={totpCode} onChange={setTotpCode} />
            <DialogFooter>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button
                disabled={!valid || totpCode.length !== 6 || save.isPending}
                onClick={async () => {
                  await save.mutateAsync({ userId: target.staff.id, amountNgn, totpCode });
                  close();
                }}
              >
                {save.isPending ? 'Saving…' : 'Save rate'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({ target, onClose }: { target: Statement | null; onClose: () => void }) {
  const record = useRecordCommissionPayment();
  const [reference, setReference] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setReference('');
    setTotpCode('');
    setError(null);
    onClose();
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md">
        {target && (
          <>
            <DialogHeader>
              <DialogTitle>Record commission paid to {target.staff.name}</DialogTitle>
              <DialogDescription>
                {formatMoney(target.payableNgn, 'NGN')}: everything owed up to the end of {monthLabel(target.month)}. Send the transfer
                first, then record it here. It cannot be edited afterwards, and {target.staff.name} is emailed a statement.
              </DialogDescription>
            </DialogHeader>
            <FloatingInput id="reference" label="Transfer reference" value={reference} onChange={(e) => setReference(e.target.value)} error={error ?? undefined} />
            <TotpField value={totpCode} onChange={setTotpCode} />
            <DialogFooter>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button
                disabled={totpCode.length !== 6 || record.isPending}
                onClick={async () => {
                  const parsed = recordCommissionPaymentSchema.safeParse({ staffUserId: target.staff.id, month: target.month, reference, totpCode });
                  if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the reference');
                  await record.mutateAsync(parsed.data);
                  close();
                }}
              >
                {record.isPending ? 'Recording…' : 'Record payment'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
