import { formatMoney, type StaffCommissionStatement } from '@luvngift/shared';

const naira = (kobo: number) => formatMoney(kobo, 'NGN');

export const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** A month's statement: brought forward, each delivery (or void), and what is payable. */
export function CommissionLines({ statement, orderHref }: { statement: StaffCommissionStatement; orderHref?: (id: string) => string }) {
  return (
    <div className="space-y-2 text-sm">
      {statement.broughtForwardNgn !== 0 && (
        <div className="flex justify-between text-muted-foreground">
          <span>Brought forward (unpaid from earlier months)</span>
          <span>{naira(statement.broughtForwardNgn)}</span>
        </div>
      )}
      {statement.lines.length === 0 ? (
        <p className="text-muted-foreground">No deliveries this month.</p>
      ) : (
        <div className="divide-y rounded-md border">
          {statement.lines.map((l) => (
            <div key={`${l.commissionId}-${l.kind}`} className="flex items-center justify-between gap-2 px-3 py-2">
              <span>
                {orderHref ? (
                  <a href={orderHref(l.orderId)} className="font-mono underline-offset-2 hover:underline">{l.reference}</a>
                ) : (
                  <span className="font-mono">{l.reference}</span>
                )}
                <span className="text-muted-foreground">
                  {' · '}
                  {l.kind === 'EARNED' ? 'delivered' : 'refunded or cancelled'} {new Date(l.at).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos' })}
                </span>
              </span>
              <span className={l.amountNgn < 0 ? 'text-destructive' : ''}>{naira(l.amountNgn)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-between font-medium">
        <span>{statement.payment ? 'Paid' : statement.monthEnded ? 'Payable' : 'So far this month (incl. brought forward)'}</span>
        <span>{naira(statement.payment ? statement.payment.amountNgn : statement.payableNgn)}</span>
      </div>
      {statement.payment && (
        <p className="text-xs text-muted-foreground">
          Paid {new Date(statement.payment.paidAt).toLocaleDateString('en-GB')} · reference {statement.payment.reference}
        </p>
      )}
    </div>
  );
}
