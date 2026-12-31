'use client';

import { useOrderConversation } from '@/hooks/use-orders';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConversationThread } from '@/components/orders/conversation-thread';
import { OrderMessageComposer } from '@/components/orders/order-message-composer';

const PLACEHOLDER: Record<string, string> = {
  BUNDLE: 'Ask about your order, delivery or the gift…',
  SUBSCRIPTION: 'Ask about this delivery…',
};

/**
 * Messages with our team on a bundle order or a subscription delivery. A custom
 * gift request shows the same thread inside its quote panel instead.
 *
 * The API decides whether posting is open (paid and not closed) and says why
 * not. With nothing to show and nothing to post, the card is left out, so an
 * unpaid checkout does not show an empty "Messages" box.
 */
export function OrderMessages({ orderId }: { orderId: string }) {
  const { data: conversation } = useOrderConversation(orderId);
  if (!conversation) return null;

  const { messagingBlock, messages, kind } = conversation;
  if (messagingBlock && messages.length === 0) return null;

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-base">Messages</CardTitle>
        <p className="text-sm text-muted-foreground">
          {messagingBlock ?? 'Questions about this order? Write to our team here.'}
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <ConversationThread conversation={conversation} viewer="CUSTOMER" />
        {!messagingBlock && (
          <OrderMessageComposer orderId={orderId} placeholder={PLACEHOLDER[kind] ?? PLACEHOLDER.BUNDLE} />
        )}
      </CardContent>
    </Card>
  );
}
