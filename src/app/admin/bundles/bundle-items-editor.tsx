'use client';

import { useState } from 'react';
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
import { ChevronDown, GripVertical, ListPlus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FloatingInput } from '@/components/ui/floating-field';
import type { BundleFormValues } from './page';

type BundleForm = UseFormReturn<BundleFormValues>;

const emptyItem = () => ({ name: '', description: '', quantity: 1 });

/**
 * The bundle's items, in the order they are saved and shown to customers.
 * Each item is a one-line summary that opens to edit, one at a time, so a
 * 15-item bundle stays a short list. A row with a validation error is always
 * open. Rows can be dragged by their handle (or moved with Space + arrow keys
 * on the handle), and "Insert below" adds a row right after the one clicked.
 */
export function BundleItemsEditor({ form }: { form: BundleForm }) {
  const { fields, append, insert, remove, move } = useFieldArray({
    control: form.control,
    name: 'items',
  });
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
  isOpen: boolean;
  autoFocus: boolean;
  canRemove: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onInsertBelow: () => void;
}

function SortableItemRow(props: RowProps) {
  const { id, idx, form, isOpen, canRemove, onToggle, onRemove, onInsertBelow } = props;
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
        <ItemSummary idx={idx} item={item} open={open} onToggle={onToggle} />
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
      {open && <ItemFields idx={idx} form={form} autoFocus={props.autoFocus} />}
    </div>
  );
}

interface SummaryProps {
  idx: number;
  item: { name?: string; description?: string; quantity?: number | string } | undefined;
  open: boolean;
  onToggle: () => void;
}

/** The closed row: "3. 2× Non-Alcoholic Fruit Wine · 750ml bottle", click to open. */
function ItemSummary({ idx, item, open, onToggle }: SummaryProps) {
  const qty = Number(item?.quantity) || 1;
  const name = item?.name?.trim();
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
      <ChevronDown
        className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
      />
    </button>
  );
}

function ItemFields({ idx, form, autoFocus }: { idx: number; form: BundleForm; autoFocus: boolean }) {
  const errors = form.formState.errors.items?.[idx];
  return (
    <div className="space-y-2 border-t px-3 pb-3 pt-2">
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <FloatingInput
            id={`bundle-item-${idx}-name`}
            label="Item name"
            autoFocus={autoFocus}
            error={errors?.name?.message}
            {...form.register(`items.${idx}.name`)}
          />
        </div>
        <FloatingInput
          id={`bundle-item-${idx}-qty`}
          label="Qty"
          type="number"
          min="1"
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
