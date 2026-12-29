'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { useAdminOrderConversation, useAdminSendOrderMessage } from '@/hooks/use-admin';
import { useOrderLive } from '@/hooks/use-order-live';
import { ConversationThread } from '@/components/orders/conversation-thread';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { MESSAGE_MAX } from '@luvngift/shared';

const KIND_LABEL: Record<string, string> = {
  BUNDLE: 'Bundle order',
  SUBSCRIPTION: 'Subscription delivery',
};

/**
 * Ops' side of the message thread on a bundle order or a subscription
 * delivery: the same thread a custom request has, without quotes. The API
 * decides whether posting is open (paid and not closed) and says why not.
 */
export function AdminOrderMessages({ orderId }: { orderId: string }) {
  const { data: conversation, isLoading } = useAdminOrderConversation(orderId);
  useOrderLive(orderId, [['admin', 'orders']]);

  if (isLoading || !conversation) {
    return <div className="flex justify-center py-6"><Spinner /></div>;
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">
        {KIND_LABEL[conversation.kind] ?? 'Order'} — messages with the customer
      </p>
      <div className="max-h-80 overflow-y-auto rounded-md border p-3">
        <ConversationThread conversation={conversation} viewer="ADMIN" />
      </div>
      {conversation.messagingBlock ? (
        <p className="text-xs text-muted-foreground">{conversation.messagingBlock}</p>
      ) : (
        <AdminOrderComposer
          orderId={orderId}
          placeholder="Write to the customer about this order. They are emailed and can reply on their order page."
        />
      )}
    </div>
  );
}

/** Ops' message box, on any order's thread. */
export function AdminOrderComposer({ orderId, placeholder }: { orderId: string; placeholder: string }) {
  const send = useAdminSendOrderMessage(orderId);
  const [body, setBody] = useState('');

  return (
    <div className="space-y-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={MESSAGE_MAX}
        rows={2}
        placeholder={placeholder}
        aria-label="Message to the customer"
      />
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={send.isPending || !body.trim()}
          onClick={() => send.mutate(body.trim(), { onSuccess: () => setBody('') })}
        >
          <Send className="h-3.5 w-3.5" /> Send message
        </Button>
      </div>
    </div>
  );
}
