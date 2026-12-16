'use client';

/**
 * Conversation (custom gift requests only): what the customer asked for, then
 * the quote rounds and messages, unchanged from the old panel.
 */

import { MessageSquareText } from 'lucide-react';
import { CustomOrderSection } from '../custom-order-section';
import { Block, Panel } from './panel';

export function ConversationTab({
  order,
  onChangeStatus,
}: {
  order: any;
  onChangeStatus: (status: string) => void;
}) {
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
