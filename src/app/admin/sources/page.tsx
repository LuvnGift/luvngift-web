'use client';

import { useState } from 'react';
import { formatMoney, trafficSourceLabel, type TrafficReportRow } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { useTrafficReport } from '@/hooks/use-traffic';
import { TrackedLinkBuilder } from './tracked-link-builder';
import { consentShare, conversion } from './sources-stats';

const RANGES = [7, 30, 90, 365] as const;

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    return null;
  }
})();
const countryName = (code: string | null) => (code ? regionNames?.of(code) ?? code : 'Unknown');
const cad = (cents: number) => formatMoney(cents, 'CAD');

function rowLabel(r: TrafficReportRow) {
  if (r.source === 'unknown') return 'Not recorded';
  return trafficSourceLabel(r);
}

/**
 * Admin → Sources: which sources bring visitors, sign-ups and paying customers.
 * Three columns come from three places (see TrafficReport in shared), so read
 * across a row: many arrivals and no sign-ups is a source worth less than it
 * looks; few arrivals and several orders is one worth more.
 */
export default function SourcesPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { data, isLoading, isError } = useTrafficReport(days);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Sources</h1>
          <p className="text-sm text-muted-foreground">
            Where visitors came from, and which sources bring paying customers.
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <Button key={r} size="sm" variant={r === days ? 'default' : 'outline'} onClick={() => setDays(r)}>
              {r === 365 ? '1y' : `${r}d`}
            </Button>
          ))}
        </div>
      </div>

      {isLoading && !data ? (
        <div className="h-64 animate-pulse rounded-lg bg-muted" />
      ) : isError || !data ? (
        <p className="text-sm text-muted-foreground">The report could not be loaded.</p>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Totals">
            <Total label="Arrivals from outside" value={data.totals.landings.toLocaleString()} />
            <Total label="Sign-ups" value={data.totals.signups.toLocaleString()} />
            <Total label="Paid orders" value={data.totals.paidOrders.toLocaleString()} />
            <Total label="Subscriptions started" value={data.totals.subscriptions.toLocaleString()} />
            <Total label="Revenue" value={cad(data.totals.revenueCad)} sub="CA$, orders + subscription charges" />
          </section>

          <section className="rounded-lg border bg-card">
            <div className="border-b p-4">
              <h2 className="font-semibold">By source</h2>
              <p className="text-xs text-muted-foreground">
                Arrivals are counted for every visitor arriving from another site or a tagged link. A sign-up is
                credited to the source that first brought the person; an order to the latest source within 30
                days before it.
              </p>
            </div>
            {data.rows.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Nothing recorded in this range yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="p-3 font-medium">Source</th>
                      <th className="p-3 font-medium">Campaign</th>
                      <Num>Arrivals</Num>
                      <Num>Sign-ups</Num>
                      <Num>Paid orders</Num>
                      <Num>Subscriptions</Num>
                      <Num>Revenue</Num>
                      <Num title="Paid orders and subscriptions per 100 arrivals">Per 100 arrivals</Num>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={`${r.source}|${r.medium}|${r.campaign}`} className="border-b last:border-0">
                        <td className="p-3 font-medium">{rowLabel(r)}</td>
                        <td className="p-3 text-muted-foreground">{r.campaign ?? '—'}</td>
                        <Cell>{r.landings}</Cell>
                        <Cell>{r.signups}</Cell>
                        <Cell>{r.paidOrders}</Cell>
                        <Cell>{r.subscriptions}</Cell>
                        <Cell>{r.revenueCad ? cad(r.revenueCad) : '—'}</Cell>
                        <Cell>{conversion(r) ?? '—'}</Cell>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t p-3 text-xs text-muted-foreground">
              “Not recorded” is everyone whose browser sent no source: from before tracking began, through
              the app’s older versions, or a visit we could not read. Links you share in WhatsApp or by text
              arrive with no referrer, so tag them (below) or they count as “direct”.
            </p>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-lg border bg-card">
              <h2 className="border-b p-4 font-semibold">By country</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="p-3 font-medium">Country</th>
                    <Num>Arrivals</Num>
                    <Num>Sign-ups</Num>
                    <Num>Paid orders</Num>
                    <Num>Revenue</Num>
                  </tr>
                </thead>
                <tbody>
                  {data.countries.map((c) => (
                    <tr key={c.country ?? 'unknown'} className="border-b last:border-0">
                      <td className="p-3">{countryName(c.country)}</td>
                      <Cell>{c.landings}</Cell>
                      <Cell>{c.signups}</Cell>
                      <Cell>{c.paidOrders}</Cell>
                      <Cell>{c.revenueCad ? cad(c.revenueCad) : '—'}</Cell>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t p-3 text-xs text-muted-foreground">
                Arrivals by where the visitor was; sign-ups and orders by the buyer’s billing country.
              </p>
            </section>

            <section className="rounded-lg border bg-card">
              <h2 className="border-b p-4 font-semibold">Pages people arrive on</h2>
              <table className="w-full text-sm">
                <tbody>
                  {data.landingPages.map((p) => (
                    <tr key={p.landingPath} className="border-b last:border-0">
                      <td className="p-3 break-all">{p.landingPath}</td>
                      <Cell>{p.landings}</Cell>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="border-t p-3 text-sm">
                <p className="font-medium">Devices</p>
                <p className="text-muted-foreground">
                  {data.devices.length === 0
                    ? '—'
                    : data.devices.map((d) => `${d.device} ${d.landings}`).join(' · ')}
                </p>
                <p className="mt-3 font-medium">Cookie banner answers</p>
                <p className="text-muted-foreground">
                  {data.consent.all} allowed analytics · {data.consent.essential} declined
                  {consentShare(data.consent) !== null && ` · ${consentShare(data.consent)}% allowed`}
                </p>
              </div>
            </section>
          </div>
        </>
      )}

      <TrackedLinkBuilder />
    </div>
  );
}

function Total({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Num({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <th className="p-3 text-right font-medium" title={title}>
      {children}
    </th>
  );
}

function Cell({ children }: { children: React.ReactNode }) {
  return <td className="p-3 text-right tabular-nums">{children}</td>;
}
