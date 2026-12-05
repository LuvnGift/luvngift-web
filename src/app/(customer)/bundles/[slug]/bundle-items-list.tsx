'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { BundleItem } from '@luvngift/shared';
import { cn } from '@/lib/utils';
import { BUNDLE_ITEMS_ANCHOR } from '@/lib/bundle-links';

/** How many items show before "Show all". */
const VISIBLE = 6;
/** Hiding fewer than this many behind a button saves nothing, so show them all. */
const MIN_HIDDEN = 3;

/**
 * A bundle's contents. Each item is a name with its description on the line
 * below, two columns from `sm` up, so long descriptions no longer wrap into a
 * ragged second column. Past {@link VISIBLE} items the rest are collapsed.
 *
 * Collapsed items are hidden with CSS, never left out of the markup: the page
 * is server-rendered so Google indexes every item, and that must stay true.
 */
export function BundleItemsList({ items }: { items: BundleItem[] }) {
  const [expanded, setExpanded] = useState(false);

  // Arriving from a card's "+N more" (#whats-included) means "show me
  // everything". Read after mount: the server never sees the hash.
  useEffect(() => {
    const openIfLinked = () => {
      if (window.location.hash === `#${BUNDLE_ITEMS_ANCHOR}`) setExpanded(true);
    };
    openIfLinked();
    window.addEventListener('hashchange', openIfLinked);
    return () => window.removeEventListener('hashchange', openIfLinked);
  }, []);
  const collapsible = items.length - VISIBLE >= MIN_HIDDEN;
  const hiddenCount = collapsible ? items.length - VISIBLE : 0;

  return (
    <div id={BUNDLE_ITEMS_ANCHOR} className="scroll-mt-24">
      <h2 className="text-sm font-semibold mb-3">
        What&apos;s included
        <span className="ml-1.5 font-normal text-muted-foreground">
          · {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </h2>
      <ul id="bundle-items" className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {items.map((item, i) => (
          <li
            key={item.id}
            className={cn('flex gap-2 text-sm', collapsible && !expanded && i >= VISIBLE && 'hidden')}
          >
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-500" />
            <div className="min-w-0">
              <p className="leading-snug">
                {item.quantity > 1 && (
                  <span className="font-medium">{item.quantity}× </span>
                )}
                {item.name}
              </p>
              {item.description && (
                <p className="text-xs leading-snug text-muted-foreground">{item.description}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {collapsible && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="bundle-items"
          onClick={() => setExpanded((e) => !e)}
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          {expanded ? 'Show fewer' : `Show all ${items.length} items (${hiddenCount} more)`}
          <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
        </button>
      )}
    </div>
  );
}
