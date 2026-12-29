'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { useSendOrderMessage } from '@/hooks/use-orders';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MESSAGE_MAX, orderMessageSchema } from '@luvngift/shared';

/**
 * The customer's message box on an order's thread, for every kind of order.
 * Rendered only while the API says posting is open (`messagingBlock` null).
 */
export function OrderMessageComposer({ orderId, placeholder }: { orderId: string; placeholder: string }) {
  const send = useSendOrderMessage(orderId);
  const [body, setBody] = useState('');

  const submit = () => {
    if (!orderMessageSchema.safeParse({ body }).success) return;
    send.mutate(body.trim(), { onSuccess: () => setBody('') });
  };

  return (
    <div className="space-y-2 border-t pt-4">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={MESSAGE_MAX}
        rows={2}
        placeholder={placeholder}
        aria-label="Your message"
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">We will email you when we reply.</p>
        <Button size="sm" onClick={submit} disabled={send.isPending || !body.trim()} className="gap-1.5">
          <Send className="h-3.5 w-3.5" /> Send
        </Button>
      </div>
    </div>
  );
}
