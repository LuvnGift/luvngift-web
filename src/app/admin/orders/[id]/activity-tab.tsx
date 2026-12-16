'use client';

/**
 * Notes & activity: admin notes, when the order was created and last changed,
 * the raw ids for support and Stripe lookups, and deleting the order. Kept off
 * the first screen because they are looked up, not worked on.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Hash, NotebookPen, Trash2 } from 'lucide-react';
import { useDeleteOrder } from '@/hooks/use-admin';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { CopyField } from '../order-badges';
import { Panel, Row } from './panel';

function DeleteOrder({ orderId }: { orderId: string }) {
  const router = useRouter();
  const deleteOrder = useDeleteOrder();
  const [confirming, setConfirming] = useState(false);
  const remove = () => deleteOrder.mutate(orderId, { onSuccess: () => router.push('/admin/orders') });

  if (!confirming) {
    return (
      <Button variant="destructive" size="sm" className="gap-1.5" onClick={() => setConfirming(true)}>
        <Trash2 className="h-3.5 w-3.5" /> Delete order
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-destructive font-medium">This cannot be undone.</span>
      <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>Cancel</Button>
      <Button variant="destructive" size="sm" onClick={remove} disabled={deleteOrder.isPending}>
        {deleteOrder.isPending ? <Spinner size="sm" className="mr-1" /> : null}
        Confirm delete
      </Button>
    </div>
  );
}

export function ActivityTab({ order }: { order: any }) {
  return (
    <div className="space-y-4">
      <Panel title="Admin notes" icon={NotebookPen}>
        {order.adminNotes ? (
          <p className="whitespace-pre-wrap">{order.adminNotes}</p>
        ) : (
          <p className="text-muted-foreground italic">No notes. Notes are added with Change status.</p>
        )}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dates" icon={Clock}>
          <Row label="Created">{new Date(order.createdAt).toLocaleString()}</Row>
          <Row label="Last changed">{new Date(order.updatedAt).toLocaleString()}</Row>
        </Panel>
        <Panel title="IDs" icon={Hash}>
          <CopyField label="Order ID" value={order.id} />
          {order.user?.id && <CopyField label="Customer ID" value={order.user.id} />}
        </Panel>
      </div>
      <Panel title="Danger zone">
        <p className="text-muted-foreground text-xs">
          Deleting removes the order for good. It is refused while the partner has payouts due or paid.
        </p>
        <DeleteOrder orderId={order.id} />
      </Panel>
    </div>
  );
}
