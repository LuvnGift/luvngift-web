'use client';

import { useFieldArray, type UseFormReturn } from 'react-hook-form';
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
import { GripVertical, ListPlus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FloatingInput } from '@/components/ui/floating-field';
import type { BundleFormValues } from './page';

type BundleForm = UseFormReturn<BundleFormValues>;

const emptyItem = () => ({ name: '', description: '', quantity: 1 });

/**
 * The bundle's items, in the order they are saved and shown to customers.
 * Rows can be dragged by their handle (or moved with Space + arrow keys on the
 * handle), and "Insert below" adds a row right after the one clicked.
 */
export function BundleItemsEditor({ form }: { form: BundleForm }) {
  const { fields, append, insert, remove, move } = useFieldArray({
    control: form.control,
    name: 'items',
  });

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

  const listError = form.formState.errors.items;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Bundle Items</Label>
        <Button type="button" variant="outline" size="sm" onClick={() => append(emptyItem())}>
          <Plus className="h-3 w-3 mr-1" />
          Add Item
        </Button>
      </div>
      {fields.length > 1 && (
        <p className="text-xs text-muted-foreground">
          Drag the handle to reorder. Customers see items in this order.
        </p>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          {fields.map((field, idx) => (
            <SortableItemRow
              key={field.id}
              id={field.id}
              idx={idx}
              form={form}
              canRemove={fields.length > 1}
              onRemove={() => remove(idx)}
              onInsertBelow={() => insert(idx + 1, emptyItem())}
            />
          ))}
        </SortableContext>
      </DndContext>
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
  canRemove: boolean;
  onRemove: () => void;
  onInsertBelow: () => void;
}

function SortableItemRow({ id, idx, form, canRemove, onRemove, onInsertBelow }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  const errors = form.formState.errors.items?.[idx];

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-lg border bg-background p-3 space-y-2 ${
        isDragging ? 'relative z-10 shadow-lg ring-2 ring-primary/40' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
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
          <span className="text-xs font-medium text-muted-foreground">Item {idx + 1}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={onInsertBelow}>
            <ListPlus className="h-3 w-3 mr-1" />
            Insert below
          </Button>
          {canRemove && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remove item ${idx + 1}`}
              onClick={onRemove}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <FloatingInput
            id={`bundle-item-${idx}-name`}
            label="Item name"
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
