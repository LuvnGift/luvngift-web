'use client';

import { useMemo, useState } from 'react';
import { Plus, Pencil, Ban, Trash2, MapPin, Tags, FileSpreadsheet, AlertTriangle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NIGERIAN_STATES, getCurrencySymbol, multipleUnitsWarning, type NigerianState } from '@luvngift/shared';
import {
  useAllCatalogueItems,
  useCreateCatalogueItem,
  useUpdateCatalogueItem,
  useDeactivateCatalogueItem,
  useDeleteCatalogueItem,
  useAdminItemCategories,
  type CatalogueItemInput,
} from '@/hooks/use-admin';
import { CategoryManager } from './category-manager';
import { ImportDialog } from './import-dialog';
import { catalogueItemFormSchema, fieldErrors } from '@/lib/admin-schemas';
import { canonicalState } from '@/lib/catalogue-sheet';

/**
 * The form's state: the request body, plus the currency an older item was
 * costed in (shown so admin re-costs it in naira; the API always stores NGN
 * and ignores this field).
 */
type ItemForm = CatalogueItemInput & { currency?: string };

interface CatalogueItem extends Omit<ItemForm, 'categoryId' | 'availableStates'> {
  id: string;
  category: string;
  /** Null for an item saved before categories were managed: it must be re-filed. */
  categoryId: string | null;
  availableStates: string[];
  isActive: boolean;
}

const UNFILED = '__unfiled';


/**
 * Items costed before box sizing may be in another currency. They are hidden
 * from the box picker until re-costed in naira.
 */
const isLegacy = (item: { currency?: string }) => (item.currency ?? 'NGN') !== 'NGN';

const EMPTY: ItemForm = {
  name: '',
  description: '',
  price: 0,
  currency: 'NGN',
  categoryId: '',
  stock: 0,
  isActive: true,
  availableStates: [],
};

export default function AdminCataloguePage() {
  // Every item, not just the first page: an import can add hundreds at once.
  const { data, isLoading } = useAllCatalogueItems();
  const createItem = useCreateCatalogueItem();
  const updateItem = useUpdateCatalogueItem();
  const deactivateItem = useDeactivateCatalogueItem();
  const deleteItem = useDeleteCatalogueItem();
  const { data: categories = [] } = useAdminItemCategories();
  const [managing, setManaging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState<CatalogueItem | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ItemForm>(EMPTY);
  // Price is entered in major units; the API stores the smallest unit.
  const [priceMajor, setPriceMajor] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  // State names saved before the form checked them (e.g. "lagos" typed by hand).
  const [unknownStates, setUnknownStates] = useState<string[]>([]);

  const items: CatalogueItem[] = useMemo(
    () => (data ?? []).map((i) => ({ ...i, description: i.description ?? undefined })),
    [data],
  );

  // Grouped in aisle order. Unfiled items come first: they need attention.
  const groups = useMemo(() => {
    const byId = new Map<string, CatalogueItem[]>();
    for (const item of items) {
      const key = item.categoryId ?? UNFILED;
      byId.set(key, [...(byId.get(key) ?? []), item]);
    }
    const ordered: { key: string; label: string; items: CatalogueItem[] }[] = [];
    const unfiled = byId.get(UNFILED);
    if (unfiled) ordered.push({ key: UNFILED, label: 'Needs a category', items: unfiled });
    for (const c of categories) {
      const list = byId.get(c.id);
      if (list) ordered.push({ key: c.id, label: c.name, items: list });
    }
    return ordered;
  }, [items, categories]);

  // Client-side: every item is already loaded. Matches name, description,
  // aisle or state, so "rice", "tubers" and "lagos" all work.
  const query = search.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!query) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) =>
          [item.name, item.description ?? '', g.label, ...(item.availableStates ?? [])].some((t) =>
            t.toLowerCase().includes(query),
          ),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);
  const matchCount = visibleGroups.reduce((n, g) => n + g.items.length, 0);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setPriceMajor('');
    setErrors({});
    setUnknownStates([]);
    setOpen(true);
  };

  const openEdit = (item: CatalogueItem) => {
    const saved = item.availableStates ?? [];
    const known = saved.map(canonicalState).filter((s): s is NigerianState => s !== null);
    setUnknownStates(saved.filter((s) => !canonicalState(s)));
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? '',
      price: item.price,
      currency: item.currency ?? 'NGN',
      categoryId: item.categoryId ?? '',
      stock: item.stock ?? 0,
      isActive: item.isActive,
      availableStates: [...new Set(known)],
    });
    // A legacy cost is in another currency. Pre-filling it would let one click
    // save CA$12 as ₦12, so the field starts empty and must be entered in naira.
    setPriceMajor(isLegacy(item) ? '' : (item.price / 100).toString());
    setErrors({});
    setOpen(true);
  };

  const toggleState = (state: NigerianState) => {
    const current = form.availableStates ?? [];
    setForm({
      ...form,
      availableStates: current.includes(state)
        ? current.filter((s) => s !== state)
        : [...current, state],
    });
  };

  const handleSubmit = async () => {
    const parsed = catalogueItemFormSchema.safeParse({
      ...form,
      priceMajor,
      description: form.description || undefined,
      availableStates: form.availableStates ?? [],
    });

    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});

    const { priceMajor: major, ...rest } = parsed.data;
    const payload = { ...rest, price: Math.round(Number(major) * 100) };

    try {
      if (editing) await updateItem.mutateAsync({ id: editing.id, ...payload });
      else await createItem.mutateAsync(payload);
      setOpen(false);
    } catch {
      // surfaced by the hook
    }
  };

  const handleDeactivate = (item: CatalogueItem) => {
    if (
      !confirm(
        `Deactivate "${item.name}"? Subscribers can no longer pick it. Existing deliveries that include it are unaffected.`,
      )
    )
      return;
    deactivateItem.mutate(item.id);
  };

  const handleDelete = (item: CatalogueItem) => {
    if (
      !confirm(
        `Delete "${item.name}" for good? This can't be undone. Only an item that was never used on a bundle, order or subscription can be deleted; anything else, deactivate instead.`,
      )
    )
      return;
    deleteItem.mutate(item.id);
  };

  const saving = createItem.isPending || updateItem.isPending;
  // A warning, not a block: some real units are multi-packs.
  const unitsWarning = multipleUnitsWarning(form.name, form.description);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Subscription catalogue</h1>
          <p className="text-muted-foreground text-sm">
            The items subscribers choose from when building their box, with what each costs to
            source in naira. Subscribers never see the cost, only how much of their box an item
            uses. Leave states empty to offer an item nationwide.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setManaging(true)}>
            <Tags className="h-4 w-4 mr-1" /> Categories
          </Button>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <FileSpreadsheet className="h-4 w-4 mr-1" /> Import from Excel
          </Button>
          <Button onClick={openNew}>
            <Plus className="h-4 w-4 mr-1" /> Add item
          </Button>
        </div>
      </div>

      <CategoryManager open={managing} onOpenChange={setManaging} />
      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        categoryNames={categories.map((c) => c.name)}
        items={items}
      />

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">No catalogue items yet.</p>
          <p className="text-sm text-muted-foreground mt-1">
            Subscribers can&apos;t build a box until you add some. Start with a few staples —
            rice, oil, tomatoes.
          </p>
          <div className="mt-4 flex justify-center gap-2 flex-wrap">
            <Button onClick={openNew}>
              <Plus className="h-4 w-4 mr-1" /> Add the first item
            </Button>
            <Button variant="outline" onClick={() => setImporting(true)}>
              <FileSpreadsheet className="h-4 w-4 mr-1" /> Import from Excel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search items, categories or states..."
                aria-label="Search catalogue"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {query ? `${matchCount} of ${items.length} items` : `${items.length} items`}
            </p>
          </div>

          {visibleGroups.length === 0 && (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Nothing matches &ldquo;{search.trim()}&rdquo;.
            </div>
          )}

        {visibleGroups.map(({ key, label, items: catItems }) => (
          <section key={key}>
            <h2
              className={`text-xs uppercase tracking-wide mb-2 ${key === UNFILED ? 'text-red-700 font-semibold' : 'text-muted-foreground'}`}
            >
              {label}
              {key === UNFILED && (
                <span className="ml-2 normal-case tracking-normal font-normal">
                  Saved before categories were managed. Edit each one and pick a category.
                </span>
              )}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {catItems.map((item) => (
                <li
                  key={item.id}
                  className={`flex flex-col justify-between gap-2 rounded-lg border p-3 ${
                    item.isActive ? '' : 'opacity-60'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm flex items-center gap-2 flex-wrap">
                      {item.name}
                      {!item.isActive && (
                        <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-0.5 text-xs font-semibold">
                          Inactive
                        </span>
                      )}
                      {isLegacy(item) && (
                        <span className="rounded-full bg-red-100 text-red-800 px-2 py-0.5 text-xs font-semibold">
                          Needs a naira cost: hidden from subscribers
                        </span>
                      )}
                    </p>
                    {item.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2" title={item.description}>
                        {item.description}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1 min-w-0">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                      {(item.availableStates?.length ?? 0) === 0
                        ? 'Nationwide'
                        : `${item.availableStates.length} state${item.availableStates.length === 1 ? '' : 's'}: ${item.availableStates.slice(0, 4).join(', ')}${item.availableStates.length > 4 ? '…' : ''}`}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-sm font-medium mr-auto">
                      {getCurrencySymbol(item.currency ?? 'NGN')}
                      {isLegacy(item)
                        ? (item.price / 100).toFixed(2)
                        : Math.round(item.price / 100).toLocaleString('en-NG')}
                    </span>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {item.isActive && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-red-600"
                        onClick={() => handleDeactivate(item)}
                        aria-label={`Deactivate ${item.name}`}
                      >
                        <Ban className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-red-600"
                      onClick={() => handleDelete(item)}
                      disabled={deleteItem.isPending}
                      aria-label={`Delete ${item.name}`}
                      title="Delete for good (only if never used)"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit item' : 'Add catalogue item'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <FloatingInput
                id="name"
                label="Name"
                hint="For example: Bag of rice (5kg)."
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                error={errors.name}
              />
              <div className="space-y-1">
                <FloatingSelect
                  id="category"
                  label="Category"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  error={errors.categoryId}
                >
                  <option value="">{categories.length ? 'Choose a category' : 'Add a category first'}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </FloatingSelect>
                <button
                  type="button"
                  onClick={() => setManaging(true)}
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  Not listed? Manage categories
                </button>
              </div>
            </div>

            <FloatingTextarea
              id="description"
              label="Description (optional)"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              error={errors.description}
            />
            {unitsWarning && (
              <p className="text-xs text-amber-800 bg-amber-50 rounded-md p-2 flex gap-1.5 -mt-2">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                {unitsWarning}
              </p>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <FloatingInput
                  id="price"
                  label="Sourcing cost (₦)"
                  type="number"
                  min={0}
                  step="1"
                  value={priceMajor}
                  onChange={(e) => setPriceMajor(e.target.value)}
                  error={errors.priceMajor}
                />
                {editing && isLegacy(editing) ? (
                  <p className="text-xs text-red-700">
                    This was costed as {getCurrencySymbol(editing.currency!)}
                    {(editing.price / 100).toFixed(2)}. Enter what it costs in naira to bring it back
                    into the box picker.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    What one unit costs the vendor to buy. Keep it current: boxes are sized
                    against it.
                  </p>
                )}
              </div>
              <FloatingInput
                id="stock"
                label="Stock"
                type="number"
                min={0}
                value={form.stock}
                // A cleared number input reads '' — Number('') is 0, but NaN
                // would render as an empty controlled input and get sent on.
                onChange={(e) =>
                  setForm({ ...form, stock: e.target.value === '' ? 0 : Number(e.target.value) })
                }
                error={errors.stock}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Available in</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setForm({ ...form, availableStates: [] })}
                  >
                    Nationwide
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setForm({ ...form, availableStates: [...NIGERIAN_STATES] })}
                  >
                    Select all
                  </Button>
                </div>
              </div>
              {unknownStates.length > 0 && (
                <p className="text-xs text-red-700 mb-2">
                  Saved with state names we don&apos;t recognise: {unknownStates.join(', ')}. They
                  are dropped when you save, so tick the states this item is really available in.
                </p>
              )}
              <p className="text-xs text-muted-foreground mb-2">
                {(form.availableStates?.length ?? 0) === 0
                  ? 'No states selected — this item is offered nationwide.'
                  : `${form.availableStates!.length} selected.`}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto rounded-md border p-2">
                {NIGERIAN_STATES.map((state) => (
                  <label key={state} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.availableStates?.includes(state) ?? false}
                      onChange={() => toggleState(state)}
                      className="h-3.5 w-3.5"
                    />
                    {state}
                  </label>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive ?? true}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="h-4 w-4"
              />
              Active — subscribers can pick this
            </label>

            <div className="flex gap-2 pt-2">
              <Button onClick={handleSubmit} disabled={saving}>
                {saving ? <><Spinner size="sm" className="mr-2" />Saving…</> : editing ? 'Save changes' : 'Add item'}
              </Button>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
