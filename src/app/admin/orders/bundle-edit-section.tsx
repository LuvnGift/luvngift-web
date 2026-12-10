'use client';

import { Minus, PencilLine, Plus } from 'lucide-react';
import { formatMoney, type BundleEditChange, type OrderBundleEditSummary } from '@luvngift/shared';

/**
 * A customised bundle order: the customer added, removed or re-quantified items
 * at checkout. The API saves the published bundle as it stood then, so this
 * stays right after the bundle is edited or republished.
 */

/** Marks an order whose bundle the customer changed. Shown in the list and the panel. */
export function CustomisedBadge({ edit }: { edit?: unknown }) {
  if (!edit) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      <PencilLine className="h-3 w-3" />
      Customised
    </span>
  );
}

const ICON: Record<BundleEditChange['kind'], JSX.Element> = {
  ADDED: <Plus className="h-3.5 w-3.5 text-green-700" aria-label="Added" />,
  REMOVED: <Minus className="h-3.5 w-3.5 text-red-700" aria-label="Removed" />,
  QUANTITY: <PencilLine className="h-3.5 w-3.5 text-amber-700" aria-label="Quantity changed" />,
};

function describe(c: BundleEditChange): string {
  if (c.kind === 'ADDED') return `${c.to} × ${c.name}`;
  if (c.kind === 'REMOVED') return `${c.name} (was ${c.from})`;
  return `${c.name}: ${c.from} → ${c.to}`;
}

/** What the customer changed against the published bundle, and both prices. */
export function BundleEditSection({ edit }: { edit: OrderBundleEditSummary }) {
  const usd = (cents: number) => formatMoney(cents, 'USD');
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50/60 p-3">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-amber-900">
        Customer&apos;s changes
      </p>
      <p className="mb-2 text-xs text-muted-foreground">
        Changed at checkout against the published bundle. Brief the partner from the items below,
        not the bundle page.
      </p>
      <ul className="space-y-1">
        {edit.changes.map((c) => (
          <li key={`${c.kind}-${c.customItemId ?? c.name}`} className="flex items-center gap-2">
            {ICON[c.kind]}
            <span>{describe(c)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 space-y-0.5 border-t border-amber-200 pt-2 text-xs text-muted-foreground">
        <p>
          Price: {usd(edit.publishedUsdCents)} published → <strong>{usd(edit.editedUsdCents)}</strong>{' '}
          as customised (before conversion to the buyer&apos;s currency)
        </p>
        <p>
          Goods cost:{' '}
          {edit.publishedGoodsNgn === null ? 'not recorded' : formatMoney(edit.publishedGoodsNgn, 'NGN')} →{' '}
          {formatMoney(edit.editedGoodsNgn, 'NGN')}
        </p>
      </div>
    </div>
  );
}
