'use client';

/**
 * Conversation, on every order. A custom gift request shows what the customer
 * asked for, then the quote rounds and messages; a bundle order or a
 * subscription delivery shows the same message thread without quotes.
 */

import { MessageSquareText } from 'lucide-react';
import { CustomOrderSection } from '../custom-order-section';
import { AdminOrderMessages } from '../admin-order-messages';
import { Block, Panel } from './panel';

export function ConversationTab({
  order,
  onChangeStatus,
}: {
  order: any;
  onChangeStatus: (status: string) => void;
}) {
  if (!order.quoteStatus) return <Block><AdminOrderMessages orderId={order.id} /></Block>;
  return (
    <div className="space-y-4">
      {order.specialInstructions && (
        <Panel title="What they asked for" icon={MessageSquareText}>
          <pre className="whitespace-pre-wrap font-sans text-sm text-muted-foreground">{order.specialInstructions}</pre>
        </Panel>
      )}
      <Block><CustomOrderSection order={order} onChangeStatus={onChangeStatus} /></Block>
    </div>
  );
}
