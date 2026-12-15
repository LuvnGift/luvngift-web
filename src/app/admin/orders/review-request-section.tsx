'use client';

import Link from 'next/link';
import { MessageSquareHeart, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useAskForReview } from '@/hooks/use-admin';

interface Order {
  id: string;
  status: string;
  reviewRequestedAt?: string | null;
  review?: { id: string; status: string; rating: number } | null;
}

const REVIEW_STATUS_WORD: Record<string, string> = {
  PENDING: 'waiting for moderation',
  APPROVED: 'published',
  REJECTED: 'not published',
};

/**
 * Asks the buyer for a review now, instead of waiting for the daily email
 * (2–14 days after delivery). Once per order: the daily run and this button
 * share one claim, so whichever goes first is the only ask.
 */
export function ReviewRequestSection({ order }: { order: Order }) {
  const ask = useAskForReview();
  if (order.status !== 'DELIVERED') return null;

  return (
    <div>
      <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium mb-2 flex items-center gap-1.5">
        <MessageSquareHeart className="h-3.5 w-3.5" /> Customer review
      </p>
      {order.review ? (
        <p className="text-sm flex items-center gap-1.5">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
          {order.review.rating}/5, {REVIEW_STATUS_WORD[order.review.status] ?? order.review.status}.{' '}
          <Link href="/admin/reviews" className="underline text-muted-foreground">
            Open reviews
          </Link>
        </p>
      ) : order.reviewRequestedAt ? (
        <p className="text-sm text-muted-foreground">
          Asked for a review on {new Date(order.reviewRequestedAt).toLocaleDateString()}. No review yet.
        </p>
      ) : (
        <div className="space-y-2">
          <Button size="sm" variant="outline" onClick={() => ask.mutate(order.id)} disabled={ask.isPending}>
            {ask.isPending ? <><Spinner size="sm" className="mr-2" />Sending…</> : 'Ask for a review'}
          </Button>
          <p className="text-xs text-muted-foreground">
            Emails the customer now with a link to rate this order. They are asked once per order,
            so the daily review email will not ask again.
          </p>
        </div>
      )}
    </div>
  );
}
