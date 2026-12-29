'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MarketingIssueHistoryRow } from '@luvngift/shared';
import { useMarketingHistory } from '@/hooks/use-marketing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { clickRate, sendThursday } from './issue-stats';

const PAGE_SIZE = 10;

/**
 * Every past issue and how it did. "Paid after a click" is a person who
 * clicked that week's email and paid for any order within 7 days: a signal,
 * not proof the email made the sale.
 */
export function IssueHistory() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching } = useMarketingHistory(page, PAGE_SIZE);
  const rows = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Past emails</CardTitle>
        <CardDescription>
          Clicks count the first click per person. Paid after a click: clicked, then paid for any order within 7 days.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No emails have gone out yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className={`w-full text-sm ${isFetching ? 'opacity-60' : ''}`}>
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b text-left">
                    <th className="py-2 pr-3 font-medium">Week</th>
                    <th className="py-2 pr-3 font-medium">Bundles</th>
                    <th className="py-2 pr-3 text-right font-medium">Sent</th>
                    <th className="py-2 pr-3 text-right font-medium">Clicked</th>
                    <th className="py-2 pr-3 text-right font-medium">Paid after a click</th>
                    <th className="py-2 text-right font-medium">Unsubscribed</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <HistoryRow key={row.weekOf} row={row} />
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2 text-sm">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-4 w-4" /> Newer
                </Button>
                <span className="text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Older <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function HistoryRow({ row }: { row: MarketingIssueHistoryRow }) {
  const { stats } = row;
  return (
    <tr className="border-b align-top last:border-0">
      <td className="py-2 pr-3 whitespace-nowrap">
        {sendThursday(row.weekOf).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
        <p className="text-xs text-muted-foreground">
          {row.sentAt ? (row.chosenByAdmin ? 'Chosen by admin' : 'Picked automatically') : 'Not sent'}
        </p>
      </td>
      <td className="py-2 pr-3">
        {row.headline && <p className="font-medium">{row.headline}</p>}
        <p className="text-xs text-muted-foreground">{row.bundles.map((b) => b.name).join(' · ') || 'None'}</p>
      </td>
      <td className="py-2 pr-3 text-right tabular-nums">{stats.sent}</td>
      <td className="py-2 pr-3 text-right tabular-nums">
        {stats.clicked}
        {stats.sent > 0 && <span className="ml-1 text-xs text-muted-foreground">({clickRate(stats)})</span>}
      </td>
      <td className="py-2 pr-3 text-right tabular-nums">{stats.paidAfterClick}</td>
      <td className="py-2 text-right tabular-nums">{stats.unsubscribed}</td>
    </tr>
  );
}
