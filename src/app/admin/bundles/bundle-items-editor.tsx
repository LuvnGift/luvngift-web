'use client';

import { useMemo, useState } from 'react';
import { useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangle, ChevronDown, GripVertical, ListPlus, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FloatingInput } from '@/components/ui/floating-field';
import { useAllCatalogueItems, type AdminCatalogueItem } from '@/hooks/use-admin';
import { BUNDLE_LINE_QUANTITY_MAX } from '@luvngift/shared';
import { linesCost, usable, type BundleFormValues } from './bundle-form';

type BundleForm = UseFormReturn<BundleFormValues>;
type FormLine = BundleFormValues['items'][number];
type Catalogue = Map<string, AdminCatalogueItem>;

const emptyItem = () => ({ customItemId: '', name: '', description: '', quantity: 1 });

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;


/**
 * The bundle's items, in the order they are saved and shown to customers.
 * Each item is a one-line summary that opens to edit, one at a time, so a
 * 15-item bundle stays a short list. A row with a validation error is always
 * open. Rows can be dragged by their handle (or moved with Space + arrow keys
 * on the handle), and "Insert below" adds a row right after the one clicked.
 *
 * Every line is a catalogue item: the catalogue is the master price list, and
 * the bundle's goods cost is the catalogue cost of its lines. A line saved
 * before that has no item yet and asks admin to pick one.
 */
export function BundleItemsEditor({ form }: { form: BundleForm }) {
  const { fields, append, insert, remove, move } = useFieldArray({
    control: form.control,
    name: 'items',
  });
  const { data: all = [] } = useAllCatalogueItems();
  const catalogue = useMemo(() => new Map(all.map((i) => [i.id, i])), [all]);
  const lines = useWatch({ control: form.control, name: 'items' }) ?? [];
  const total = linesCost(lines, all);
  // The open row, by field id (stable across reorders). A new bundle's first,
  // empty row starts open so there is somewhere to type.
  const [openId, setOpenId] = useState<string | null>(() =>
    fields.length === 1 ? fields[0].id : null,
  );
  const [addedId, setAddedId] = useState<string | null>(null);

  const sensors = useSensors(
    // A small distance, so clicking the handle without dragging does nothing.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = fields.findIndex((f) => f.id === active.id);
    const to = fields.findIndex((f) => f.id === over.id);
    if (from !== -1 && to !== -1) move(from, to);
  };

  // useFieldArray gives the new row its id on the next render, so open the
  // row at that index once it exists (see `pendingIndex` below).
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  if (pendingIndex !== null && fields[pendingIndex]) {
    const id = fields[pendingIndex].id;
    setPendingIndex(null);
    setOpenId(id);
    setAddedId(id);
  }

  const addAt = (index: number) => {
    if (index >= fields.length) append(emptyItem(), { shouldFocus: false });
    else insert(index, emptyItem(), { shouldFocus: false });
    setPendingIndex(index);
  };

  const listError = form.formState.errors.items;
  const addButton = (
    <Button type="button" variant="outline" size="sm" onClick={() => addAt(fields.length)}>
      <Plus className="h-3 w-3 mr-1" />
      Add Item
    </Button>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>
          Bundle Items
          <span className="ml-1.5 font-normal text-muted-foreground">({fields.length})</span>
        </Label>
        {addButton}
      </div>
      <p className="text-xs">
        {total === null ? (
          <span className="text-amber-700">Pick every item from the catalogue to see the goods cost</span>
        ) : (
          <>Catalogue cost <strong>{naira(total)}</strong></>
        )}
      </p>
      {fields.length > 1 && (
        <p className="text-xs text-muted-foreground">
          Click an item to edit it. Drag the handle to reorder; customers see items in this order.
        </p>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-1.5">
            {fields.map((field, idx) => (
              <SortableItemRow
                key={field.id}
                id={field.id}
                idx={idx}
                form={form}
                catalogue={catalogue}
                isOpen={openId === field.id}
                autoFocus={addedId === field.id}
                canRemove={fields.length > 1}
                onToggle={() => {
                  setAddedId(null);
                  setOpenId((cur) => (cur === field.id ? null : field.id));
                }}
                onRemove={() => remove(idx)}
                onInsertBelow={() => addAt(idx + 1)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {/* A second Add button at the bottom, where a long list ends. */}
      {fields.length > 4 && <div className="flex justify-end">{addButton}</div>}
      {listError && !Array.isArray(listError) && (
        <p className="text-xs text-destructive">{listError.message}</p>
      )}
    </div>
  );
}

interface RowProps {
  id: string;
  idx: number;
  form: BundleForm;
  catalogue: Catalogue;
  isOpen: boolean;
  autoFocus: boolean;
  canRemove: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onInsertBelow: () => void;
}

function SortableItemRow(props: RowProps) {
  const { id, idx, form, catalogue, isOpen, canRemove, onToggle, onRemove, onInsertBelow } = props;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  const errors = form.formState.errors.items?.[idx];
  const item = useWatch({ control: form.control, name: `items.${idx}` });
  // An error must never hide inside a closed row.
  const open = isOpen || !!errors;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-lg border bg-background ${errors ? 'border-destructive' : ''} ${
        isDragging ? 'relative z-10 shadow-lg ring-2 ring-primary/40' : ''
      }`}
    >
      <div className="flex items-center gap-1 px-1.5 py-1">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder item ${idx + 1}`}
          className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <ItemSummary idx={idx} item={item} catalogue={catalogue} open={open} onToggle={onToggle} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0"
          title="Insert an item below"
          aria-label={`Insert an item below item ${idx + 1}`}
          onClick={onInsertBelow}
        >
          <ListPlus className="h-3.5 w-3.5" />
        </Button>
        {canRemove && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            aria-label={`Remove item ${idx + 1}`}
            onClick={onRemove}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      {open && <ItemFields idx={idx} form={form} catalogue={catalogue} autoFocus={props.autoFocus} />}
    </div>
  );
}

interface SummaryProps {
  idx: number;
  item: Partial<FormLine> | undefined;
  catalogue: Catalogue;
  open: boolean;
  onToggle: () => void;
}

/** The closed row: "3. 2× Non-Alcoholic Fruit Wine · 750ml bottle   ₦9,000", click to open. */
function ItemSummary({ idx, item, catalogue, open, onToggle }: SummaryProps) {
  const qty = Number(item?.quantity) || 1;
  const name = item?.name?.trim();
  const linked = item?.customItemId ? catalogue.get(item.customItemId) : undefined;
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left text-sm hover:bg-muted/60"
    >
      <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">{idx + 1}.</span>
      <span className="min-w-0 flex-1 truncate">
        {qty > 1 && <span className="font-medium">{qty}× </span>}
        {name || <span className="italic text-muted-foreground">Untitled item</span>}
        {item?.description?.trim() && (
          <span className="text-muted-foreground"> · {item.description.trim()}</span>
        )}
      </span>
      <LineCost item={item} linked={linked} qty={qty} />
      <ChevronDown
        className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
      />
    </button>
  );
}

/** The line's catalogue cost, or why it has none. */
function LineCost({ item, linked, qty }: { item?: Partial<FormLine>; linked?: AdminCatalogueItem; qty: number }) {
  if (!item?.customItemId) {
    return <span className="shrink-0 text-xs text-amber-700">Not in catalogue</span>;
  }
  if (!usable(linked)) {
    // The catalogue is still loading, or the item was deactivated since.
    return linked ? <span className="shrink-0 text-xs text-destructive">Inactive</span> : null;
  }
  return <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{naira(linked.price * qty)}</span>;
}

interface FieldsProps {
  idx: number;
  form: BundleForm;
  catalogue: Catalogue;
  autoFocus: boolean;
}

function ItemFields({ idx, form, catalogue, autoFocus }: FieldsProps) {
  const errors = form.formState.errors.items?.[idx];
  const current = useWatch({ control: form.control, name: `items.${idx}` });
  const linked = current?.customItemId ? catalogue.get(current.customItemId) : undefined;

  const pick = (item: AdminCatalogueItem) => {
    const opts = { shouldDirty: true, shouldValidate: true };
    // Keep a display name admin typed; replace a blank one or the previous item's name.
    const name = current?.name?.trim();
    if (!name || (linked && name === linked.name)) form.setValue(`items.${idx}.name`, item.name, opts);
    // Same for the description: copy the catalogue's ("5kg bag") unless admin wrote their own.
    const desc = current?.description?.trim();
    if (!desc || (linked && desc === (linked.description ?? '').trim())) {
      form.setValue(`items.${idx}.description`, item.description?.trim() ?? '', opts);
    }
    form.setValue(`items.${idx}.customItemId`, item.id, opts);
  };

  return (
    <div className="space-y-2 border-t px-3 pb-3 pt-2">
      <CataloguePicker
        catalogue={catalogue}
        linked={linked}
        autoFocus={autoFocus && !current?.customItemId}
        error={errors?.customItemId?.message}
        onPick={pick}
      />
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <FloatingInput
            id={`bundle-item-${idx}-name`}
            label="Name customers see"
            error={errors?.name?.message}
            {...form.register(`items.${idx}.name`)}
          />
        </div>
        <FloatingInput
          id={`bundle-item-${idx}-qty`}
          label="Qty"
          type="number"
          min="1"
          max={BUNDLE_LINE_QUANTITY_MAX}
          error={errors?.quantity?.message}
          {...form.register(`items.${idx}.quantity`)}
        />
      </div>
      <FloatingInput
        id={`bundle-item-${idx}-description`}
        label="Description (optional)"
        {...form.register(`items.${idx}.description`)}
      />
    </div>
  );
}

interface PickerProps {
  catalogue: Catalogue;
  linked?: AdminCatalogueItem;
  autoFocus: boolean;
  error?: string;
  onPick: (item: AdminCatalogueItem) => void;
}

/** Search the catalogue and pick the item this line is. Shows each item's naira cost. */
function CataloguePicker({ catalogue, linked, autoFocus, error, onPick }: PickerProps) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = q
    ? [...catalogue.values()]
        .filter((i) =>
          usable(i) && `${i.name} ${i.description ?? ''} ${i.category}`.toLowerCase().includes(q),
        )
        .slice(0, 8)
    : [];

  return (
    <div className="space-y-1.5">
      <p className="text-xs">
        {linked ? (
          <>
            Catalogue item: <strong>{linked.name}</strong>
            {linked.description?.trim() && <span> ({linked.description.trim()})</span>}{' '}
            <span className="text-muted-foreground">· {naira(linked.price)} each</span>
            {!usable(linked) && <span className="ml-1 text-destructive">(inactive: pick another)</span>}
          </>
        ) : (
          <span className="flex items-center gap-1 text-amber-700">
            <AlertTriangle className="h-3.5 w-3.5" /> Pick this item from the catalogue
          </span>
        )}
      </p>
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder={linked ? 'Change catalogue item…' : 'Search the catalogue…'}
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search the catalogue"
        />
      </div>
      {q && (
        <ul className="rounded-md border text-sm">
          {matches.length === 0 && (
            <li className="px-2 py-1.5 text-muted-foreground">
              No matching active item. Add it under Catalogue first.
            </li>
          )}
          {matches.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left hover:bg-muted"
                onClick={() => {
                  onPick(item);
                  setQuery('');
                }}
              >
                <span className="min-w-0">
                  <span className="block">
                    {item.name} <span className="text-xs text-muted-foreground">· {item.category}</span>
                  </span>
                  {/* Size or pack ("5kg bag", "pack of 6") tells same-named items apart. */}
                  {item.description?.trim() && (
                    <span className="block text-xs text-muted-foreground">{item.description.trim()}</span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{naira(item.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
