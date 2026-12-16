'use client';

/**
 * The two order dialogs the list rows and the order page both open: change
 * status, and assign (or reassign) the partner. Moved here unchanged from the
 * list page so there is one copy of each.
 */

import { useState } from 'react';
import { isVendorAssignable, shortId } from '@luvngift/shared';
import { useAssignVendor, useUpdateOrderStatus, useVendors } from '@/hooks/use-admin';
import { useOrderFulfilment } from '@/hooks/use-partners';
import { Button } from '@/components/ui/button';
import { FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { customOrderStatusBlock } from './custom-order-section';
import { ORDER_STATUSES } from './order-badges';

export function UpdateStatusDialog({
  order,
  onClose,
  initialStatus,
}: {
  order: any;
  onClose: () => void;
  /** Preselect a status, e.g. CANCELLED from a custom order's "Cancel request". */
  initialStatus?: string;
}) {
  const [newStatus, setNewStatus] = useState(initialStatus ?? order.status);
  const [adminNotes, setAdminNotes] = useState('');
  const updateStatus = useUpdateOrderStatus();

  const handleSubmit = () => {
    updateStatus.mutate(
      { id: order.id, status: newStatus, adminNotes: adminNotes || undefined },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update Order Status</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <FloatingSelect
            id="order-status"
            label="Status"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value)}
          >
            {ORDER_STATUSES.map((s) => {
              const blocked = customOrderStatusBlock(order, s);
              return (
                <option key={s} value={s} disabled={!!blocked}>
                  {s}{blocked ? ` — ${blocked}` : ''}
                </option>
              );
            })}
          </FloatingSelect>
          <StatusChangeNotes order={order} newStatus={newStatus} />
          <FloatingTextarea
            id="order-admin-notes"
            label="Admin notes (optional)"
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            note="Internal notes about this status change."
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={updateStatus.isPending}>
            {updateStatus.isPending ? 'Updating...' : 'Update Status'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** What cancelling or reopening a custom request does, before it is done. */
function StatusChangeNotes({ order, newStatus }: { order: any; newStatus: string }) {
  if (!order.quoteStatus) return null;
  if (newStatus === 'CANCELLED' && order.status !== 'CANCELLED') {
    return (
      <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        Cancelling withdraws any open quote and closes the conversation. The customer is
        emailed that the order was cancelled — if you want to tell them why, send a
        message from the order first.
      </p>
    );
  }
  if (order.status === 'CANCELLED' && newStatus === 'PENDING') {
    return (
      <p className="rounded-md border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
        Reopening lets you message the customer and send a new quote again.
      </p>
    );
  }
  return null;
}

/** Approved partners, those covering the recipient's state first, best score first. */
function useAssignablePartners(order: any) {
  // APPROVED only: without a status filter the list included pending and rejected
  // applicants. The API filters isActive only when no status is given, so filter it here.
  const { data: vendorsData, isLoading } = useVendors(1, 100, '', false, 'APPROVED');
  // Partners covering the recipient's state, best score first (the API ranks them).
  const { data: fulfilment } = useOrderFulfilment(order.id);
  const covering = fulfilment?.candidates ?? [];
  const coveringIds = new Set(covering.map((c) => c.id));
  const scoreOf = new Map(covering.map((c) => [c.id, c.score?.score ?? null]));
  const approved = (vendorsData?.vendors ?? []).filter(isVendorAssignable);
  const vendors = [
    ...covering.map((c) => approved.find((v: any) => v.id === c.id)).filter(Boolean),
    ...approved.filter((v: any) => !coveringIds.has(v.id)),
  ];
  return { vendors, coveringIds, scoreOf, isLoading };
}

export function AssignVendorDialog({ order, onClose }: { order: any; onClose: () => void }) {
  const [vendorId, setVendorId] = useState(order.vendor?.id ?? '');
  const { vendors, coveringIds, scoreOf, isLoading } = useAssignablePartners(order);
  const assign = useAssignVendor();

  const handleSubmit = () => {
    if (!vendorId) return;
    assign.mutate({ orderId: order.id, vendorId }, { onSuccess: onClose });
  };
  const optionLabel = (v: any) =>
    `${v.name} · ${v.state}` +
    (coveringIds.has(v.id)
      ? ` · covers ${order.deliveryState}${scoreOf.get(v.id) != null ? ` · score ${scoreOf.get(v.id)}` : ' · not scored yet'}`
      : ` · does not list ${order.deliveryState}`);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Assign Partner</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              Order <span className="font-mono font-medium">{shortId(order.id)}</span>
              {' '}— recipient: <span className="font-medium">{order.recipientName}</span>
            </p>
            {order.vendor && (
              <p className="text-xs text-muted-foreground">
                Currently assigned to: <span className="font-medium">{order.vendor.name}</span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            {isLoading ? (
              <div className="flex justify-center py-4"><Spinner /></div>
            ) : vendors.length === 0 ? (
              <p className="text-sm text-muted-foreground italic">
                No approved, active vendors. Approve a vendor first.
              </p>
            ) : (
              <FloatingSelect
                id="order-vendor"
                label="Vendor"
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
              >
                <option value="">Choose a vendor…</option>
                {vendors.map((v: any) => (
                  <option key={v.id} value={v.id}>{optionLabel(v)}</option>
                ))}
              </FloatingSelect>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            Assigning a partner moves the order to <strong>PROCESSING</strong>, gives them the order's partner line, and sends their link by email and SMS. They are paid on the schedule set on their profile.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            disabled={!vendorId || assign.isPending || vendors.length === 0}
          >
            {assign.isPending ? 'Assigning...' : 'Assign Vendor'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
