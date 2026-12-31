'use client';

import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { formatMoney, salePrice, type Bundle, type EditableItem, type EditedBundleLine } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { AddCatalogueItems, CatalogueLineList } from '@/components/catalogue/item-picker';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useBundleEditCatalogue, useBundleQuote } from '@/hooks/use-bundles';
import { useUserCurrency } from '@/hooks/use-exchange-rates';
import { addOne, isUnedited, linesOf, maxFor } from '@/lib/bundle-edit';

/** How long typing or clicking settles before the price is asked again. */
const QUOTE_DEBOUNCE_MS = 400;

interface Props {
  bundle: Bundle;
  /** The edit so far; null = the published bundle. */
  value: EditedBundleLine[] | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = back to the published bundle. */
  onApply: (lines: EditedBundleLine[] | null) => void;
}

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/**
 * The customer's bundle editor: remove items, change quantities, add items
 * from our catalogue. The price is the API's, asked again as they edit; it is
 * what they pay for this order only. Nothing here shows a cost per item.
 */
export function BundleEditor({ bundle, value, open, onOpenChange, onApply }: Props) {
  const [draft, setDraft] = useState<EditedBundleLine[]>(() => value ?? linesOf(bundle.items));
  useEffect(() => {
    if (open) setDraft(value ?? linesOf(bundle.items));
  }, [open, value, bundle.items]);

  const catalogue = useBundleEditCatalogue(bundle.id, open);
  const maxQuantity = catalogue.data?.maxQuantity ?? 1;
  const settled = useDebounced(draft, QUOTE_DEBOUNCE_MS);
  const quote = useBundleQuote(bundle.id, open && settled.length ? settled : null);
  const pending = settled !== draft || quote.isFetching;
  const unedited = isUnedited(bundle.items, draft);

  const names = useMemo(() => lineNames(bundle, catalogue.data?.items ?? []), [bundle, catalogue.data]);
  const max = (id: string) => maxFor(bundle.items, id, maxQuantity);
  // Going back to the original needs no quote: it sells at its published price
  // even when one of its items can no longer be added to a customised bundle.
  const canApply = draft.length > 0 && (
    unedited || (!pending && !!quote.data && !quote.data.belowMinimum && !quote.isError)
  );

  const apply = () => {
    onApply(unedited ? null : draft);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Customise {bundle.name}</DialogTitle>
          <DialogDescription>
            Remove what they won&apos;t need, change quantities, or add from our catalogue. The price updates as
            you go and applies to this gift only.
          </DialogDescription>
        </DialogHeader>

        <CatalogueLineList
          lines={draft}
          names={names}
          max={max}
          onChange={setDraft}
          emptyText="Nothing in the bundle yet. Add something below."
        />

        {catalogue.isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : (
          <AddCatalogueItems
            items={catalogue.data?.items ?? []}
            lines={draft}
            onAdd={(id) => setDraft((d) => addOne(d, id, max(id)))}
          />
        )}

        <PriceFooter bundle={bundle} quote={quote} pending={pending} unedited={unedited} empty={!draft.length} />

        <div className="flex flex-wrap gap-2 pt-1">
          <Button onClick={apply} disabled={!canApply} className="flex-1">
            {unedited ? 'Keep the original bundle' : 'Use this bundle'}
          </Button>
          <Button
            variant="outline"
            onClick={() => setDraft(linesOf(bundle.items))}
            disabled={unedited}
            className="gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Each line's name and note: the bundle's own wording for its items, the catalogue's for added ones. */
function lineNames(bundle: Bundle, catalogue: EditableItem[]) {
  const names = new Map<string, { name: string; description?: string | null }>();
  for (const i of catalogue) names.set(i.id, { name: i.name, description: i.description });
  for (const i of bundle.items) if (i.customItemId) names.set(i.customItemId, i);
  return names;
}

function PriceFooter({
  bundle,
  quote,
  pending,
  unedited,
  empty,
}: {
  bundle: Bundle;
  quote: ReturnType<typeof useBundleQuote>;
  pending: boolean;
  unedited: boolean;
  empty: boolean;
}) {
  const { currency, convert, ready } = useUserCurrency();
  const money = (usdCents: number) => (ready ? formatMoney(convert(usdCents), currency) : '…');
  const error = (quote.error as any)?.response?.data?.error?.message as string | undefined;

  return (
    <div className="rounded-md bg-muted/50 p-3 text-sm">
      <div className="flex items-baseline justify-between">
        <span className="font-medium">{unedited ? 'Price' : 'Your bundle'}</span>
        <span className="text-lg font-semibold">
          {empty ? '—' : quote.data ? money(quote.data.usdCents) : <Spinner size="sm" />}
          {pending && quote.data && <Spinner size="sm" className="ml-2 inline" />}
        </span>
      </div>
      {quote.data?.sale && (
        <p className="text-xs text-muted-foreground">
          Includes {quote.data.sale.name}: {quote.data.sale.percent}% off (was {money(quote.data.listUsdCents)}).
        </p>
      )}
      {!unedited && (
        <p className="text-xs text-muted-foreground">
          The original bundle is{' '}
          {money(quote.data?.sale ? salePrice(bundle.price, quote.data.sale.percent) : bundle.price)}.
        </p>
      )}
      {quote.data?.belowMinimum && (
        <p className="mt-1 text-xs text-destructive">
          A customised bundle must be at least {money(quote.data.minimumUsdCents)}. Add an item or two.
        </p>
      )}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      <p className="mt-1 text-xs text-muted-foreground">Delivery to Nigeria included. No separate fees.</p>
    </div>
  );
}
