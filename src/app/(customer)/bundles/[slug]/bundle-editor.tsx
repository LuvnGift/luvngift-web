'use client';

import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, RotateCcw, Search, X } from 'lucide-react';
import { formatMoney, type Bundle, type EditableItem, type EditedBundleLine } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useBundleEditCatalogue, useBundleQuote } from '@/hooks/use-bundles';
import { useUserCurrency } from '@/hooks/use-exchange-rates';
import { addOne, isUnedited, linesOf, maxFor, setQuantity } from '@/lib/bundle-edit';

/** How long typing or clicking settles before the price is asked again. */
const QUOTE_DEBOUNCE_MS = 400;
/** Items listed under the search box at once. */
const MATCHES_SHOWN = 12;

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
  const canApply = draft.length > 0 && !pending && !!quote.data && !quote.data.belowMinimum && !quote.isError;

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

        <LineList
          lines={draft}
          names={names}
          max={max}
          onChange={setDraft}
        />

        {catalogue.isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : (
          <AddItems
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

function LineList({
  lines,
  names,
  max,
  onChange,
}: {
  lines: EditedBundleLine[];
  names: Map<string, { name: string; description?: string | null }>;
  max: (id: string) => number;
  onChange: (next: EditedBundleLine[]) => void;
}) {
  if (!lines.length) {
    return <p className="rounded-md border p-3 text-sm text-muted-foreground">Nothing in the bundle yet. Add something below.</p>;
  }
  return (
    <ul className="divide-y rounded-md border">
      {lines.map((line) => {
        const text = names.get(line.customItemId);
        const label = text?.name ?? 'Item';
        return (
          <li key={line.customItemId} className="flex items-center gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate">{label}</span>
              {text?.description && <span className="block truncate text-xs text-muted-foreground">{text.description}</span>}
            </span>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`One fewer ${label}`}
              onClick={() => onChange(setQuantity(lines, line.customItemId, line.quantity - 1, max(line.customItemId)))}>
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="w-6 text-center tabular-nums">{line.quantity}</span>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`One more ${label}`}
              disabled={line.quantity >= max(line.customItemId)}
              onClick={() => onChange(setQuantity(lines, line.customItemId, line.quantity + 1, max(line.customItemId)))}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" aria-label={`Remove ${label}`}
              onClick={() => onChange(setQuantity(lines, line.customItemId, 0, 1))}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** Search or browse by aisle; items already in the bundle are left out. */
function AddItems({ items, lines, onAdd }: { items: EditableItem[]; lines: EditedBundleLine[]; onAdd: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const categories = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);
  const inBundle = new Set(lines.map((l) => l.customItemId));
  const q = query.trim().toLowerCase();
  const matches = items
    .filter((i) => !inBundle.has(i.id))
    .filter((i) => (!category || i.category === category) && (!q || `${i.name} ${i.category}`.toLowerCase().includes(q)));

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Add items</p>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search our catalogue" value={query}
            onChange={(e) => setQuery(e.target.value)} aria-label="Search items to add" />
        </div>
        <select className="rounded-md border bg-background px-2 text-sm" value={category}
          onChange={(e) => setCategory(e.target.value)} aria-label="Filter by aisle">
          <option value="">All aisles</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {(q || category) && (
        <ul className="divide-y rounded-md border text-sm">
          {matches.length === 0 && <li className="px-3 py-2 text-muted-foreground">Nothing matches.</li>}
          {matches.slice(0, MATCHES_SHOWN).map((item) => (
            <li key={item.id} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.category}
                  {item.availableStates.length > 0 && ` · only in ${item.availableStates.join(', ')}`}
                </span>
              </span>
              <Button type="button" size="sm" variant="outline" onClick={() => onAdd(item.id)}>Add</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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
      {!unedited && <p className="text-xs text-muted-foreground">The original bundle is {money(bundle.price)}.</p>}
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
