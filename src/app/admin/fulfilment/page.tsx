'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CalendarClock, ChevronDown, ClipboardList, ShieldAlert, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  useFulfilmentBoard,
  type FulfilmentBoard,
  type FulfilmentOrderKind,
  type FulfilmentProblemKind,
} from '@/hooks/use-admin';
import { shortDate } from '../subscriptions/labels';
import { adminOrderHref } from '@/lib/admin-order-sections';
import { OpenFlagsCard } from '@/components/ops/open-flags-card';

const HORIZONS = [7, 14, 31];

const PROBLEM_LABEL: Record<FulfilmentProblemKind, { label: string; paid: boolean }> = {
  AWAITING_VENDOR: { label: 'Paid, no vendor', paid: true },
  BOX_HELD: { label: 'Box held for review', paid: true },
  LINK_UNOPENED: { label: 'Vendor link not opened', paid: true },
  PAST_DUE: { label: 'Payment failing', paid: false },
  BOX_WILL_HOLD: { label: 'Box will be held', paid: false },
  VENDOR_UNAVAILABLE: { label: 'Standing vendor unavailable', paid: false },
  NO_STANDING_VENDOR: { label: 'No standing vendor', paid: false },
};

const ORDER_KIND_LABEL: Record<FulfilmentOrderKind, string> = {
  BUNDLE: 'Bundle',
  CUSTOM: 'Custom gift',
  SUBSCRIPTION: 'Subscription',
};

export default function FulfilmentBoardPage() {
  const [days, setDays] = useState(7);
  const { data, isLoading, isFetching } = useFulfilmentBoard(days);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Fulfilment</h1>
          <p className="text-muted-foreground text-sm max-w-2xl">
            Every order that needs a person (bundles, custom gifts and subscriptions), what each partner
            has to buy, and the subscription deliveries coming up. Upcoming deliveries are forecasts:
            each becomes an order when Stripe collects, or on the day a paid year&apos;s next delivery is due.
          </p>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Look ahead">
          {HORIZONS.map((d) => (
            <Button key={d} size="sm" variant={d === days ? 'default' : 'outline'} onClick={() => setDays(d)}>
              {d} days
            </Button>
          ))}
        </div>
      </div>

      {isLoading || !data ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : (
        <div className={`space-y-6 ${isFetching ? 'opacity-70' : ''}`}>
          <OpenFlagsCard />
          <Problems board={data} />
          <VendorLists board={data} />
          <Upcoming board={data} />
        </div>
      )}
    </div>
  );
}

function Problems({ board }: { board: FulfilmentBoard }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" /> Needs attention ({board.problems.length})
      </h2>
      {board.problems.length === 0 ? (
        <p className="text-sm text-muted-foreground rounded-lg border border-dashed p-4">Nothing needs attention.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {board.problems.map((p, i) => {
            const meta = PROBLEM_LABEL[p.kind];
            const href = p.orderId ? adminOrderHref(p.orderId, 'fulfilment') : p.subscriptionId ? `/admin/subscriptions/${p.subscriptionId}` : null;
            return (
              <li key={`${p.kind}-${p.orderId ?? p.subscriptionId}-${i}`} className="p-3 flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <p className="text-sm font-medium flex items-center gap-2 flex-wrap">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${meta.paid ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                      {meta.label}
                    </span>
                    {p.orderKind && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{ORDER_KIND_LABEL[p.orderKind]}</span>
                    )}
                    {p.reference && <span className="font-mono text-xs">{p.reference}</span>}
                  </p>
                  <p className="text-sm text-muted-foreground mt-0.5">{p.detail}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-muted-foreground">{meta.paid ? 'since' : 'charges'} {shortDate(p.since)}</p>
                  {href && <Link href={href} className="text-sm text-primary hover:underline">Open</Link>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Opens every partner's list, so Print shows them all, then prints. */
function printLists() {
  document.querySelectorAll<HTMLDetailsElement>('details[data-shopping-list]').forEach((d) => {
    d.open = true;
  });
  window.print();
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function PartnerList({ group }: { group: FulfilmentBoard['vendors'][number] }) {
  const items = group.shoppingList.reduce((n, l) => n + l.quantity, 0);
  const parts = [
    plural(group.openOrders, 'order', 'orders'),
    group.upcomingCycles ? plural(group.upcomingCycles, 'upcoming delivery', 'upcoming deliveries') : null,
    plural(items, 'item to buy', 'items to buy'),
  ].filter(Boolean);
  return (
    <details data-shopping-list className="rounded-lg border group">
      <summary className="flex cursor-pointer list-none [&::-webkit-details-marker]:hidden items-center justify-between gap-3 p-3 hover:bg-muted/50">
        <span className="font-medium">{group.vendor.name}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {parts.join(' · ')}
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t p-3 space-y-2">
        {group.shoppingList.length > 0 && (
          <ul className="text-sm space-y-0.5">
            {group.shoppingList.map((line, i) => (
              <li key={`${line.name}-${i}`} className="flex justify-between gap-3">
                <span>
                  {line.name}
                  {line.unlinked && (
                    <span
                      className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                      title="This order line is not linked to a catalogue item (an older bundle, or a substitution). It may be the same product as a catalogue item listed with the same name."
                    >
                      not linked to catalogue
                    </span>
                  )}
                </span>
                <span className="font-mono">×{line.quantity}</span>
              </li>
            ))}
          </ul>
        )}
        {group.customGifts > 0 && (
          <p className="text-xs text-muted-foreground">
            Plus {plural(group.customGifts, 'custom gift', 'custom gifts')}: bought from the agreed brief on the order, so
            not listed here.
          </p>
        )}
      </div>
    </details>
  );
}

function VendorLists({ board }: { board: FulfilmentBoard }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-semibold flex items-center gap-2">
          <ClipboardList className="h-4 w-4" /> What each partner is buying
        </h2>
        {board.vendors.length > 0 && (
          <Button size="sm" variant="ghost" onClick={printLists}>
            <Printer className="h-4 w-4 mr-1" /> Print lists
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        For each partner: the orders they have accepted and not yet sent, plus their subscription deliveries in
        the next {board.days} days, with every item added up so they can buy in one trip (the weekly partner email
        has the same list). Open a partner to see it. Orders with no partner yet are under Needs attention.
      </p>
      {board.vendors.length === 0 ? (
        <p className="text-sm text-muted-foreground rounded-lg border border-dashed p-4">
          No partner has anything to buy in this window.
        </p>
      ) : (
        <div className="space-y-2">
          {board.vendors.map((g) => <PartnerList key={g.vendor.id} group={g} />)}
        </div>
      )}
    </section>
  );
}

function Upcoming({ board }: { board: FulfilmentBoard }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold flex items-center gap-2">
        <CalendarClock className="h-4 w-4" /> Subscription deliveries in the next {board.days} days ({board.upcoming.length})
      </h2>
      {board.upcoming.length === 0 ? (
        <p className="text-sm text-muted-foreground rounded-lg border border-dashed p-4">No deliveries are due in this window.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {board.upcoming.map((u) => (
            <li key={u.subscriptionId}>
              <Link href={`/admin/subscriptions/${u.subscriptionId}`} className="block p-3 hover:bg-muted/50">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {u.planName} for {u.recipientName} · {u.destination}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      From {u.subscriber} ·{' '}
                      {u.vendor ? (
                        <span className={u.vendorAssignable ? '' : 'text-amber-700'}>{u.vendor.name}</span>
                      ) : (
                        <span className="text-amber-700">no standing vendor</span>
                      )}
                    </p>
                    {u.dietaryFlags.length > 0 && (
                      <p className="text-xs text-amber-800 mt-0.5 flex items-center gap-1">
                        <ShieldAlert className="h-3 w-3" /> {u.dietaryFlags.join(', ')}
                      </p>
                    )}
                    {u.boxWarning && <p className="text-xs text-red-700 mt-0.5">{u.boxWarning}</p>}
                  </div>
                  <div className="text-right text-xs text-muted-foreground shrink-0">
                    <p>{u.paidAhead ? `Paid for the year · order made ${shortDate(u.billsAt)}` : `Charged ${shortDate(u.billsAt)}`}</p>
                    <p>Deliver from {shortDate(u.deliveryFrom)}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
