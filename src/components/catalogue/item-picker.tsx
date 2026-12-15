'use client';

import { useMemo, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import type { EditableItem, EditLine } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { setLineQuantity } from '@luvngift/shared';

/**
 * Picking catalogue items: the chosen lines with quantity controls, and a
 * search to add more. Used by the bundle editor and the custom gift builder.
 * Shows no costs: prices come from the API, for the whole gift.
 */

/** Text for a line: the bundle's own wording for its items, the catalogue's otherwise. */
export type LineNames = Map<string, { name: string; description?: string | null }>;

export function catalogueNames(items: EditableItem[]): LineNames {
  return new Map(items.map((i) => [i.id, { name: i.name, description: i.description }]));
}

/** What the search matches: name, description (sizes like 5kg / 10kg live there) and aisle. */
function searchText(item: EditableItem): string {
  return `${item.name} ${item.description ?? ''} ${item.category}`.toLowerCase();
}

/** Items listed under the search box at once. */
const MATCHES_SHOWN = 12;

export function CatalogueLineList({
  lines,
  names,
  max,
  onChange,
  emptyText,
}: {
  lines: EditLine[];
  names: LineNames;
  max: (id: string) => number;
  onChange: (next: EditLine[]) => void;
  emptyText: string;
}) {
  if (!lines.length) {
    return <p className="rounded-md border p-3 text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="divide-y rounded-md border">
      {lines.map((line) => {
        const text = names.get(line.customItemId);
        const label = text?.name ?? 'Item';
        const limit = max(line.customItemId);
        return (
          <li key={line.customItemId} className="flex items-center gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate">{label}</span>
              {text?.description && <span className="block truncate text-xs text-muted-foreground">{text.description}</span>}
            </span>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`One fewer ${label}`}
              onClick={() => onChange(setLineQuantity(lines, line.customItemId, line.quantity - 1, limit))}>
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="w-6 text-center tabular-nums">{line.quantity}</span>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`One more ${label}`}
              disabled={line.quantity >= limit}
              onClick={() => onChange(setLineQuantity(lines, line.customItemId, line.quantity + 1, limit))}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" aria-label={`Remove ${label}`}
              onClick={() => onChange(setLineQuantity(lines, line.customItemId, 0, 1))}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** Search or browse by aisle; items already chosen are left out. */
export function AddCatalogueItems({
  items,
  lines,
  onAdd,
  title = 'Add items',
}: {
  items: EditableItem[];
  lines: EditLine[];
  onAdd: (id: string) => void;
  title?: string;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const categories = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);
  const chosen = new Set(lines.map((l) => l.customItemId));
  const q = query.trim().toLowerCase();
  const matches = items
    .filter((i) => !chosen.has(i.id))
    .filter((i) => (!category || i.category === category) && (!q || searchText(i).includes(q)));

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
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
                {item.description && (
                  <span className="line-clamp-2 text-xs text-foreground/80">{item.description}</span>
                )}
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
