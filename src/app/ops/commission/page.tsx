'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { formatMoney } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useMyCommission } from '@/hooks/use-commission';
import { CommissionLines, monthLabel } from '@/components/commission/commission-lines';

/**
 * The Head of Partner Network's pay: a fixed amount for every delivered
 * order. Order references and the commission only, never what the order cost.
 */
export default function OpsCommissionPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Commission />
    </Suspense>
  );
}

function Commission() {
  const params = useSearchParams();
  const [month, setMonth] = useState<string | undefined>(params.get('month') ?? undefined);
  const { data, isLoading } = useMyCommission(month);

  if (isLoading || !data) return <Spinner />;
  const s = data.statement;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Commission</h1>
        <p className="text-muted-foreground text-sm">
          {data.rateNgn > 0
            ? `You earn ${formatMoney(data.rateNgn, 'NGN')} for every order delivered. A refund or cancellation takes it back.`
            : 'No commission rate is set for your account yet.'}
        </p>
      </div>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{monthLabel(s.month)}</p>
            <p className="text-muted-foreground text-sm">{s.deliveries} {s.deliveries === 1 ? 'delivery' : 'deliveries'}</p>
          </div>
          <CommissionLines statement={s} orderHref={(id) => `/ops/orders/${id}`} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y p-0">
          {data.months.map((m) => (
            <div key={m.month} className="flex items-center justify-between gap-2 px-6 py-3 text-sm">
              <span>{monthLabel(m.month)}</span>
              <span className="flex items-center gap-3">
                <span className="text-muted-foreground">{m.deliveries} delivered</span>
                <span>{formatMoney(m.monthTotalNgn, 'NGN')}</span>
                <span className="w-12 text-xs text-muted-foreground">{m.paid ? 'Paid' : ''}</span>
                <Button size="sm" variant={m.month === s.month ? 'default' : 'ghost'} onClick={() => setMonth(m.month)}>
                  View
                </Button>
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
