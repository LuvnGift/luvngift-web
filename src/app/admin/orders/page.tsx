'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  useAdminOrders, useReconcilePayments, useCancelTestModeOrders, type ReconcileResult,
} from '@/hooks/use-admin';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { AdminPagination } from '@/components/admin/admin-pagination';
import { Eye, UserCheck, ShieldCheck, AlertTriangle } from 'lucide-react';
import { OrderFilters } from './order-filters';
import {
  ORDER_TABS,
  parseOrderListParams,
  withOrderListParams,
  type OrderListParams,
} from '@/lib/admin-order-tabs';
import { adminOrderHref, asOrderSection, isOrderId } from '@/lib/admin-order-sections';
import { CustomisedBadge } from './bundle-edit-section';
import { QuoteStageBadge, assignBlock, statusColors } from './order-badges';
import { AssignVendorDialog, UpdateStatusDialog } from './order-dialogs';
import { shortId } from '@luvngift/shared';

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Asks Stripe for the real payment status of every PENDING order and completes
 * the ones that actually paid.
 *
 * Always previews first. The apply step sends confirmation emails and queues
 * invoices, so it must never run on a click-through — a buyer receiving a
 * confirmation for an order that was not paid is worse than the stranding.
 */
function ReconcilePaymentsDialog() {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<ReconcileResult | null>(null);
  const reconcile = useReconcilePayments();
  const cancelTestMode = useCancelTestModeOrders();

  function start() {
    setPreview(null);
    setOpen(true);
    reconcile.mutate({ dryRun: true }, { onSuccess: setPreview });
  }

  function apply() {
    reconcile.mutate(
      { dryRun: false },
      {
        onSuccess: () => {
          setOpen(false);
          setPreview(null);
        },
      },
    );
  }

  const busy = reconcile.isPending || cancelTestMode.isPending;
  const recoverable = preview?.recovered.length ?? 0;
  const testModeIds = preview?.testMode ?? [];

  function clearTestMode() {
    cancelTestMode.mutate(testModeIds, {
      onSuccess: () => reconcile.mutate({ dryRun: true }, { onSuccess: setPreview }),
    });
  }

  return (
    <>
      <Button variant="outline" onClick={start} disabled={busy}>
        <ShieldCheck className="mr-2 h-4 w-4" />
        Reconcile payments
      </Button>

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Reconcile stranded payments</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              Checks every pending order against Stripe and completes the ones that were
              really paid. Orders that were not paid are left untouched.
            </p>

            {busy && !preview && (
              <div className="flex items-center gap-2 py-6">
                <Spinner />
                <span className="text-muted-foreground">Asking Stripe…</span>
              </div>
            )}

            {preview && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md border p-3">
                    <div className="text-xl font-semibold">{preview.scanned}</div>
                    <div className="text-muted-foreground text-xs">Pending checked</div>
                  </div>
                  <div className="rounded-md border p-3">
                    <div className="text-xl font-semibold text-green-700">{recoverable}</div>
                    <div className="text-muted-foreground text-xs">Paid but stuck</div>
                  </div>
                  <div className="rounded-md border p-3">
                    <div className="text-xl font-semibold">{preview.stillUnpaid.length}</div>
                    <div className="text-muted-foreground text-xs">Genuinely unpaid</div>
                  </div>
                </div>

                {testModeIds.length > 0 && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="font-medium">
                      {testModeIds.length} test-mode leftover{testModeIds.length === 1 ? '' : 's'}
                    </p>
                    <p className="text-muted-foreground mt-1">
                      Created before the Stripe key was switched to live, so no real payment
                      was ever taken and they can never be recovered. Cancelling them keeps
                      the record but clears them out of pending.
                    </p>
                    <p className="mt-2 font-mono text-xs">
                      {testModeIds.map(shortId).join(', ')}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={clearTestMode}
                      disabled={busy}
                    >
                      {cancelTestMode.isPending ? 'Cancelling…' : 'Cancel these orders'}
                    </Button>
                  </div>
                )}

                {recoverable > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                    <div className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>
                        Applying this moves {recoverable} order{recoverable === 1 ? '' : 's'} to
                        PROCESSING and sends {recoverable === 1 ? 'its' : 'their'} confirmation
                        email and invoice. {recoverable === 1 ? 'This buyer has' : 'These buyers have'} already been charged.
                      </p>
                    </div>
                  </div>
                )}

                {preview.failed.length > 0 && (
                  <div className="rounded-md border border-red-200 bg-red-50 p-3 text-red-900">
                    <p className="font-medium">Could not be checked</p>
                    <ul className="mt-1 space-y-1">
                      {preview.failed.map((f) => (
                        <li key={f.orderId} className="font-mono text-xs">
                          {shortId(f.orderId)} — {f.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {recoverable === 0 && preview.failed.length === 0 && testModeIds.length === 0 && (
                  <p className="text-muted-foreground">
                    Nothing to recover. Every pending order matches Stripe.
                  </p>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Close
            </Button>
            <Button onClick={apply} disabled={busy || recoverable === 0}>
              {busy && preview ? 'Recovering…' : `Recover ${recoverable || ''} order${recoverable === 1 ? '' : 's'}`.trim()}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** What an empty list means depends on the tab — "nothing to do" is good news. */
function emptyMessage(tab: string, q: string, customised: boolean): string {
  if (q) return `No orders match “${q}” in this tab.`;
  if (customised) return 'No customised orders in this tab.';
  if (tab === 'needs-action') return 'Nothing needs your attention right now.';
  const label = ORDER_TABS.find((t) => t.id === tab)?.label ?? 'this tab';
  return `No orders in ${label}.`;
}

export default function AdminOrdersPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Tab, search, sort and page live in the URL, so refresh, back and shared
  // links keep the view. Changing any of them replaces the URL in place.
  const listParams = parseOrderListParams(searchParams);
  const { tab, q, page } = listParams;
  const { data, isLoading, isPlaceholderData } = useAdminOrders(listParams);
  const searchString = searchParams.toString();
  const updateList = useCallback(
    (next: Partial<OrderListParams>) => {
      const qs = withOrderListParams(searchString, next);
      router.replace(qs ? `/admin/orders?${qs}` : '/admin/orders', { scroll: false });
    },
    [router, searchString],
  );

  // Admin alert emails (and older links) point at `?order=<id>`, from when an
  // order opened as a dialog over this list. Send them to the order's own page,
  // on the tab the link names (a message alert opens the conversation).
  const linkedOrderId = searchParams.get('order');
  const linkedTab = asOrderSection(searchParams.get('tab'));
  const redirecting = isOrderId(linkedOrderId);
  useEffect(() => {
    if (isOrderId(linkedOrderId)) router.replace(adminOrderHref(linkedOrderId, linkedTab));
  }, [linkedOrderId, linkedTab, router]);
  const [updateOrder, setUpdateOrder] = useState<any>(null);
  const [assignOrder, setAssignOrder] = useState<any>(null);

  if (isLoading || redirecting) {
    return <div className="flex h-64 items-center justify-center"><Spinner /></div>;
  }

  const orders = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Orders</h1>
          <p className="text-muted-foreground text-sm">Manage customer orders, update statuses, and process refunds.</p>
        </div>
        <ReconcilePaymentsDialog />
      </div>

      <OrderFilters params={listParams} counts={data?.counts} onChange={updateList} />

      <Card className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium">Order</th>
                  <th className="px-4 py-3 text-left font-medium">Customer</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-left font-medium">Vendor</th>
                  <th className="px-4 py-3 text-left font-medium">Date</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                      {emptyMessage(tab, q, listParams.customised)}
                    </td>
                  </tr>
                ) : (
                  orders.map((order: any) => (
                    <tr key={order.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <Link href={adminOrderHref(order.id)} className="font-mono text-xs text-primary hover:underline">
                          {shortId(order.id)}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{order.user?.username}</div>
                        <div className="text-xs text-muted-foreground">{order.user?.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[order.status] ?? ''}`}>
                            {order.status}
                          </span>
                          <QuoteStageBadge quoteStatus={order.quoteStatus} />
                          <CustomisedBadge edit={order.bundleEdit} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {order.vendor?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button asChild variant="outline" size="sm" className="gap-1">
                            <Link href={adminOrderHref(order.id)}>
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1"
                            onClick={() => setAssignOrder(order)}
                            disabled={!!assignBlock(order)}
                            title={assignBlock(order) ?? undefined}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            {order.vendor ? 'Reassign' : 'Assign'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setUpdateOrder(order)}
                          >
                            Status
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <AdminPagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          noun="orders"
          onPageChange={(next) => updateList({ page: next })}
        />
      )}

      {updateOrder && (
        <UpdateStatusDialog order={updateOrder} onClose={() => setUpdateOrder(null)} />
      )}

      {assignOrder && (
        <AssignVendorDialog order={assignOrder} onClose={() => setAssignOrder(null)} />
      )}
    </div>
  );
}
