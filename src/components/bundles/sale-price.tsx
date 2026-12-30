'use client';

import { useEffect, useState } from 'react';
import { Tag } from 'lucide-react';
import { isSaleLive, saleBadge, type PublicBundleSale } from '@luvngift/shared';

/** Longest wait we schedule a re-render for (setTimeout overflows past ~24.8 days). */
const MAX_TIMER_MS = 24 * 60 * 60 * 1000;

/**
 * The sale embedded in a bundle payload, or null once it has ended.
 *
 * Bundle pages are prerendered and cached, so the payload can outlive its
 * sale (the API purges the cache when a sale ends, but a stale copy can be
 * open in a tab). Decided after mount, so server and first client render
 * agree, and re-checked when the sale ends while the page is open. Checkout
 * is the authority: it applies the sale running at that moment.
 */
export function useLiveSale(sale: PublicBundleSale | null | undefined): PublicBundleSale | null {
  const [live, setLive] = useState<PublicBundleSale | null>(null);
  useEffect(() => {
    if (!sale || !isSaleLive(sale)) {
      setLive(null);
      return;
    }
    setLive(sale);
    const msLeft = Date.parse(sale.endsAt) - Date.now();
    if (msLeft > MAX_TIMER_MS) return;
    const timer = setTimeout(() => setLive(null), msLeft);
    return () => clearTimeout(timer);
  }, [sale]);
  return live;
}

/** "ends today", "ends tomorrow", or "ends 29 Nov", in the visitor's own time zone. */
export function saleEndsText(endsAt: string, now = new Date()): string {
  const end = new Date(endsAt);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(end) - day(now)) / 86_400_000);
  if (days <= 0) return 'ends today';
  if (days === 1) return 'ends tomorrow';
  return `ends ${end.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

/** "Black Friday · 20% off · ends 29 Nov". */
export function SaleBadge({ sale, className = '' }: { sale: PublicBundleSale; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ${className}`}
    >
      <Tag className="h-3 w-3" aria-hidden />
      {saleBadge(sale)} · {saleEndsText(sale.endsAt)}
    </span>
  );
}

/** The price before the sale, struck through, for beside the sale price. */
export function WasPrice({ text }: { text: string }) {
  return (
    <span className="text-sm font-normal text-muted-foreground line-through">
      <span className="sr-only">Was </span>
      {text}
    </span>
  );
}
