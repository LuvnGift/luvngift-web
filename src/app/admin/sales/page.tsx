'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Tag } from 'lucide-react';
import type { AdminSale, SaleStatus } from '@luvngift/shared';
import { useAdminSale, useAdminSales, useDeleteSale, useEndSale } from '@/hooks/use-admin';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { SaleDialog } from './sale-dialog';
import { shortDateTime } from './sale-dates';

const TABS: { status?: SaleStatus; label: string }[] = [
  { label: 'All' },
  { status: 'ACTIVE', label: 'Running' },
  { status: 'SCHEDULED', label: 'Scheduled' },
  { status: 'ENDED', label: 'Ended' },
];

const STATUS_CHIP: Record<SaleStatus, { label: string; className: string }> = {
  ACTIVE: { label: 'Running', className: 'bg-green-100 text-green-800' },
  SCHEDULED: { label: 'Scheduled', className: 'bg-blue-100 text-blue-800' },
  ENDED: { label: 'Ended', className: 'bg-muted text-muted-foreground' },
};

/**
 * Named bundle sales ("Black Friday": 20% off). Customers see the name and the
 * percent beside the price; checkout charges the sale price. `?sale=<id>`
 * opens a sale (the order page links here).
 */
export default function AdminSalesPage() {
  return (
    <Suspense fallback={<div className="flex h-64 items-center justify-center"><Spinner /></div>}>
      <SalesPage />
    </Suspense>
  );
}

function SalesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState<SaleStatus | undefined>();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, isError } = useAdminSales(status, page);

  const openId = params.get('sale');
  const { data: openSale } = useAdminSale(openId);
  const setOpenId = (id: string | null) => router.replace(id ? `/admin/sales?sale=${id}` : '/admin/sales', { scroll: false });

  const totalPages = data?.meta.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Sales</h1>
          <p className="text-sm text-muted-foreground">
            A named sale takes one percent off every bundle in it, from its start until its end. Customers see
            &ldquo;Black Friday · 20% off&rdquo; beside the price, and checkout charges the sale price.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-1 h-4 w-4" /> New sale
        </Button>
      </div>

      <div role="tablist" aria-label="Sale status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button
            key={t.label}
            role="tab"
            aria-selected={status === t.status}
            variant={status === t.status ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setStatus(t.status);
              setPage(1);
            }}
          >
            {t.label}
            {status === t.status && data ? ` (${data.meta.total})` : ''}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex h-64 items-center justify-center"><Spinner /></div>
      ) : isError ? (
        <p className="text-sm text-destructive">Sales could not be loaded.</p>
      ) : !data || data.data.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Tag className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-muted-foreground">No sales here yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="p-3">Sale</th>
                <th className="p-3">Off</th>
                <th className="p-3">When</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Bundles</th>
                <th className="p-3 text-right">Paid orders</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.data.map((sale) => (
                <SaleRow key={sale.id} sale={sale} onOpen={() => setOpenId(sale.id)} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}

      <SaleDialog sale={null} open={creating} onOpenChange={setCreating} />
      <SaleDialog sale={openSale ?? null} open={!!openId && !!openSale} onOpenChange={(o) => !o && setOpenId(null)} />
    </div>
  );
}

function SaleRow({ sale, onOpen }: { sale: AdminSale; onOpen: () => void }) {
  const end = useEndSale();
  const remove = useDeleteSale();
  const chip = STATUS_CHIP[sale.status];

  return (
    <tr className="hover:bg-muted/30">
      <td className="p-3 font-medium">
        <button type="button" onClick={onOpen} className="text-left hover:underline">{sale.name}</button>
      </td>
      <td className="p-3">{sale.percent}%</td>
      <td className="p-3 text-xs text-muted-foreground">
        {shortDateTime(sale.startsAt)} → {shortDateTime(sale.endsAt)}
      </td>
      <td className="p-3">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${chip.className}`}>{chip.label}</span>
      </td>
      <td className="p-3 text-right">{sale.bundleCount}</td>
      <td className="p-3 text-right">{sale.paidOrders}</td>
      <td className="p-3 text-right">
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={onOpen}>{sale.status === 'ENDED' ? 'View' : 'Edit'}</Button>
          {sale.status === 'ACTIVE' && (
            <Button
              size="sm"
              variant="outline"
              disabled={end.isPending}
              onClick={() => window.confirm(`End "${sale.name}" now? Prices go back to normal straight away.`) && end.mutate(sale.id)}
            >
              End now
            </Button>
          )}
          {sale.status === 'SCHEDULED' && (
            <Button
              size="sm"
              variant="outline"
              className="text-red-700"
              disabled={remove.isPending}
              onClick={() => window.confirm(`Delete "${sale.name}"? It has not started.`) && remove.mutate(sale.id)}
            >
              Delete
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}
