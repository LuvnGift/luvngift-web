'use client';

import { useEffect, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  useAdminBundles,
  useCreateBundle,
  useUpdateBundle,
  useDeleteBundle,
  useAllOccasions,
} from '@/hooks/use-admin';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Plus, Pencil, Trash2, X, Calculator, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { AdminPagination } from '@/components/admin/admin-pagination';
import { toast } from 'sonner';
import { bundlePricingFormSchema, toBundlePricingInput, type BundlePricingFormValues } from '@/lib/admin-schemas';
import { BundlePricingFields, BundlePricingDialog, EMPTY_BUNDLE_PRICING } from './bundle-pricing';
import type { Bundle, Occasion } from '@luvngift/shared';

// Local extension: the installed @luvngift/shared types may not yet include the
// SEO fields. These come back from the API on the bundle record.
type AdminBundle = Bundle & {
  seoBody?: string | null;
  faqs?: { question: string; answer: string }[] | null;
  /** Kobo. Null = a legacy bundle whose price was typed by hand. */
  sourcingNgn?: number | null;
  /** Legacy markup pricing; null once priced on the cost stack. */
  markupBps?: number | null;
  /** The cost stack (kobo / basis points); null on a legacy bundle. The fee is the High band's at publish. */
  fulfilmentFeeNgn?: number | null;
  packagingNgn?: number | null;
  platformBps?: number | null;
  pricedNgnPerUsd?: number | null;
  pricedAt?: string | null;
  /** Legacy: what the US$ price earns at today's rate as a markup. */
  liveMarkupBps?: number | null;
  /** Cost stack: the platform share the price earns at today's rate. */
  livePlatformBps?: number | null;
};

// Kept in sync with createBundleSchema in @luvngift/shared
const bundleItemSchema = z.object({
  name: z.string().trim().min(2, 'Item name must be at least 2 characters').max(100),
  description: z.string().trim().max(500).optional(),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
});

const bundleFormSchema = z.object({
  occasionId: z.string().min(1, 'Occasion is required'),
  name: z.string().trim().min(3, 'Name must be at least 3 characters').max(100),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  estimatedDeliveryDays: z.coerce.number().int().min(1).max(30, 'Cannot exceed 30 days'),
  images: z.array(z.object({ url: z.string().url('Must be a valid URL') })).min(1, 'At least one image required'),
  items: z.array(bundleItemSchema).min(1, 'At least one item required'),
  seoBody: z.string().optional().or(z.literal('')),
  faqs: z
    .array(
      z.object({
        question: z.string().optional().or(z.literal('')),
        answer: z.string().optional().or(z.literal('')),
      }),
    )
    .optional(),
});

type BundleFormValues = z.infer<typeof bundleFormSchema>;

const defaultValues: BundleFormValues = {
  occasionId: '',
  name: '',
  description: '',
  estimatedDeliveryDays: 7,
  images: [{ url: '' }],
  items: [{ name: '', description: '', quantity: 1 }],
  seoBody: '',
  faqs: [],
};

/** Build the SEO portion of the API payload (drop empty FAQs). */
function seoPayload(values: BundleFormValues) {
  return {
    seoBody: values.seoBody?.trim() || undefined,
    faqs: (values.faqs ?? [])
      .map((f) => ({ question: (f.question ?? '').trim(), answer: (f.answer ?? '').trim() }))
      .filter((f) => f.question && f.answer),
  };
}

function BundleForm({
  form,
  occasions,
  onSubmit,
  isPending,
  submitLabel,
  onCancel,
  pricing,
}: {
  form: ReturnType<typeof useForm<BundleFormValues>>;
  occasions: Occasion[];
  onSubmit: (values: BundleFormValues) => void;
  isPending: boolean;
  submitLabel: string;
  onCancel: () => void;
  /** Rendered where the price goes. Prices are derived, never typed. */
  pricing?: React.ReactNode;
}) {
  const { fields: imageFields, append: appendImage, remove: removeImage } =
    useFieldArray({ control: form.control, name: 'images' });

  const { fields: itemFields, append: appendItem, remove: removeItem } =
    useFieldArray({ control: form.control, name: 'items' });

  const { fields: faqFields, append: appendFaq, remove: removeFaq } =
    useFieldArray({ control: form.control, name: 'faqs' });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 py-2 max-h-[75vh] overflow-y-auto pr-1">
      {/* Large screens: details and price on the left, images and items on the right. */}
      <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
      <FloatingSelect
        id="bundle-occasion"
        label="Occasion"
        value={form.watch('occasionId') ?? ''}
        onChange={(e) => form.setValue('occasionId', e.target.value, { shouldValidate: true })}
        error={form.formState.errors.occasionId?.message}
      >
        <option value="">Select occasion…</option>
        {occasions.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </FloatingSelect>

      <FloatingInput id="bundle-name" label="Name" error={form.formState.errors.name?.message} {...form.register('name')} />
      </div>

      <FloatingTextarea
        id="bundle-description"
        label="Description"
        rows={3}
        error={form.formState.errors.description?.message}
        {...form.register('description')}
      />

      {pricing}

      <FloatingInput
        id="bundle-delivery-days"
        label="Estimated delivery (days)"
        type="number"
        min="1"
        error={form.formState.errors.estimatedDeliveryDays?.message}
        {...form.register('estimatedDeliveryDays')}
      />
      </div>

      <div className="space-y-4">
      {/* Images */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Images</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => appendImage({ url: '' })}
          >
            <Plus className="h-3 w-3 mr-1" />
            Add Image
          </Button>
        </div>
        {imageFields.map((field, idx) => (
          <div key={field.id} className="flex items-start gap-2">
            <div className="flex-1">
              <FloatingInput
                id={`bundle-image-${idx}`}
                label={`Image ${idx + 1} URL`}
                inputMode="url"
                {...form.register(`images.${idx}.url`)}
              />
            </div>
            {imageFields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-12"
                aria-label={`Remove image ${idx + 1}`}
                onClick={() => removeImage(idx)}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
        {form.formState.errors.images && (
          <p className="text-xs text-destructive">
            {form.formState.errors.images.message ?? form.formState.errors.images[0]?.url?.message}
          </p>
        )}
      </div>

      {/* Items */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Bundle Items</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => appendItem({ name: '', description: '', quantity: 1 })}
          >
            <Plus className="h-3 w-3 mr-1" />
            Add Item
          </Button>
        </div>
        {itemFields.map((field, idx) => (
          <div key={field.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Item {idx + 1}</span>
              {itemFields.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeItem(idx)}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <FloatingInput
                  id={`bundle-item-${idx}-name`}
                  label="Item name"
                  error={form.formState.errors.items?.[idx]?.name?.message}
                  {...form.register(`items.${idx}.name`)}
                />
              </div>
              <FloatingInput
                id={`bundle-item-${idx}-qty`}
                label="Qty"
                type="number"
                min="1"
                error={form.formState.errors.items?.[idx]?.quantity?.message}
                {...form.register(`items.${idx}.quantity`)}
              />
            </div>
            <FloatingInput
              id={`bundle-item-${idx}-description`}
              label="Description (optional)"
              {...form.register(`items.${idx}.description`)}
            />
          </div>
        ))}
        {form.formState.errors.items && !Array.isArray(form.formState.errors.items) && (
          <p className="text-xs text-destructive">{(form.formState.errors.items as any).message}</p>
        )}
      </div>
      </div>
      </div>

      {/* SEO content (optional) */}
      <div className="rounded-lg border p-3 space-y-4">
        <p className="text-sm font-semibold">SEO content (public page)</p>
        <div className="grid gap-4 lg:grid-cols-2">

        <FloatingTextarea
          id="bundle-seo-body"
          label="About this gift"
          rows={5}
          note="Shown below the bundle. 1–2 unique paragraphs, separated by a blank line. Helps this page rank for searches."
          {...form.register('seoBody')}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>FAQs</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => appendFaq({ question: '', answer: '' })}
            >
              <Plus className="h-3 w-3 mr-1" /> Add FAQ
            </Button>
          </div>
          {faqFields.length === 0 && (
            <p className="text-xs text-muted-foreground">No FAQs yet (optional).</p>
          )}
          {faqFields.map((field, idx) => (
            <div key={field.id} className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Q{idx + 1}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => removeFaq(idx)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
              <FloatingInput id={`bundle-faq-${idx}-q`} label="Question" {...form.register(`faqs.${idx}.question`)} />
              <FloatingTextarea id={`bundle-faq-${idx}-a`} label="Answer" rows={2} {...form.register(`faqs.${idx}.answer`)} />
            </div>
          ))}
        </div>
        </div>
      </div>

      <DialogFooter className="pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving...' : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function AdminBundlesPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  // Search as the admin types, once they pause; a new search starts at page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);
  const { data, isLoading, isFetching } = useAdminBundles(page, 20, search);
  const { data: occasions = [] } = useAllOccasions();
  const createBundle = useCreateBundle();
  const updateBundle = useUpdateBundle();
  const deleteBundle = useDeleteBundle();

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminBundle | null>(null);
  const [pricingTarget, setPricingTarget] = useState<AdminBundle | null>(null);
  const [newPricing, setNewPricing] = useState<BundlePricingFormValues>(EMPTY_BUNDLE_PRICING);
  const closeCreate = () => {
    setCreateOpen(false);
    createForm.reset(defaultValues);
    setNewPricing(EMPTY_BUNDLE_PRICING);
  };

  const createForm = useForm<BundleFormValues>({
    resolver: zodResolver(bundleFormSchema),
    defaultValues,
  });

  const editForm = useForm<BundleFormValues>({
    resolver: zodResolver(bundleFormSchema),
    defaultValues,
  });

  const handleCreate = (values: BundleFormValues) => {
    const pricing = bundlePricingFormSchema.safeParse(newPricing);
    if (!pricing.success) {
      toast.error('Set the goods cost, partner fees and platform share: the price is worked out from them.');
      return;
    }
    createBundle.mutate(
      {
        ...values,
        ...toBundlePricingInput(pricing.data),
        images: values.images.map((i) => i.url),
        items: values.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          description: item.description || undefined,
        })),
        ...seoPayload(values),
      },
      {
        onSuccess: closeCreate,
      },
    );
  };

  const handleEdit = (bundle: AdminBundle) => {
    setEditTarget(bundle);
    editForm.reset({
      occasionId: bundle.occasionId,
      name: bundle.name,
      description: bundle.description,
      estimatedDeliveryDays: bundle.estimatedDeliveryDays,
      images: bundle.images.map((url) => ({ url })),
      items: bundle.items.map((item) => ({
        name: item.name,
        description: item.description ?? '',
        quantity: item.quantity,
      })),
      seoBody: bundle.seoBody ?? '',
      faqs: bundle.faqs ?? [],
    });
  };

  const handleUpdate = (values: BundleFormValues) => {
    if (!editTarget) return;
    updateBundle.mutate(
      {
        id: editTarget.id,
        ...values,
        images: values.images.map((i) => i.url),
        items: values.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          description: item.description || undefined,
        })),
        ...seoPayload(values),
      },
      { onSuccess: () => setEditTarget(null) },
    );
  };

  const handleToggleActive = (bundle: Bundle) => {
    updateBundle.mutate({ id: bundle.id, isActive: !bundle.isActive });
  };

  const handleDelete = (id: string) => {
    if (!confirm('Delete this bundle? This cannot be undone.')) return;
    deleteBundle.mutate(id);
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const bundles: AdminBundle[] = data?.data ?? [];
  const meta = data?.meta;

  const occasionMap = new Map((occasions as Occasion[]).map((o) => [o.id, o.name]));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Bundles</h1>
          <p className="text-muted-foreground text-sm max-w-2xl">
            Set what a bundle&apos;s goods and branded packaging cost in naira and the platform&apos;s share;
            the fulfilment fee is the High band fee from Settings → Fulfilment, so the price covers any state. The US$ price is worked out at today&apos;s rate when you
            publish and stays fixed until you publish again; buyers see one all-in price, converted to
            their currency at checkout.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Bundle
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by bundle or occasion name..."
            aria-label="Search bundles"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        {isFetching && <Spinner size="sm" />}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium">Name</th>
                  <th className="px-4 py-3 text-left font-medium">Occasion</th>
                  <th className="px-4 py-3 text-left font-medium">Price</th>
                  <th className="px-4 py-3 text-left font-medium">Items</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {bundles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                      {search ? `No bundles match "${search}".` : 'No bundles found.'}
                    </td>
                  </tr>
                ) : (
                  bundles.map((bundle) => (
                    <tr
                      key={bundle.id}
                      className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                    >
                      <td className="px-4 py-3 font-medium">{bundle.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {occasionMap.get(bundle.occasionId) ?? '—'}
                      </td>
                      {/* Always USD: `bundle.currency` defaulted to CAD and plays
                          no part in pricing — checkout converts FROM this US$ figure. */}
                      <td className="px-4 py-3">
                        ${(bundle.price / 100).toFixed(2)}
                        <span className="text-muted-foreground text-xs ml-1">USD</span>
                        <PricingNote bundle={bundle} />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {bundle.items?.length ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={bundle.isActive ? 'default' : 'secondary'}>
                          {bundle.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleActive(bundle)}
                            disabled={updateBundle.isPending}
                          >
                            {bundle.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPricingTarget(bundle)}
                            aria-label={`Price ${bundle.name}`}
                          >
                            <Calculator className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(bundle)}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleDelete(bundle.id)}
                            disabled={deleteBundle.isPending}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {meta && meta.totalPages > 1 && (
        <AdminPagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          noun="bundles"
          onPageChange={setPage}
        />
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => (open ? setCreateOpen(true) : closeCreate())}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>New Bundle</DialogTitle>
          </DialogHeader>
          <BundleForm
            form={createForm}
            occasions={occasions as Occasion[]}
            onSubmit={handleCreate}
            isPending={createBundle.isPending}
            submitLabel="Create Bundle"
            onCancel={closeCreate}
            pricing={
              <div className="space-y-2">
                <Label>Price</Label>
                <BundlePricingFields value={newPricing} onChange={setNewPricing} />
              </div>
            }
          />
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Edit Bundle</DialogTitle>
          </DialogHeader>
          <BundleForm
            form={editForm}
            occasions={occasions as Occasion[]}
            onSubmit={handleUpdate}
            isPending={updateBundle.isPending}
            submitLabel="Save Changes"
            onCancel={() => setEditTarget(null)}
            pricing={
              <p className="text-xs text-muted-foreground">
                To change the price, use the calculator button in the list: it works the price out from
                the cost stack.
              </p>
            }
          />
        </DialogContent>
      </Dialog>

      {pricingTarget && <BundlePricingDialog bundle={pricingTarget} onClose={() => setPricingTarget(null)} />}
    </div>
  );
}

const pctLabel = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, '')}%`;

/** Gap below the target markup at which the list prompts a republish (the daily alert uses Settings). */
const SLIPPED_BPS = 1000;

/** How the price was made, and whether the naira has eroded its margin. */
function PricingNote({ bundle }: { bundle: AdminBundle }) {
  if (bundle.sourcingNgn != null && bundle.platformBps != null) return <StackNote bundle={bundle} />;
  if (bundle.sourcingNgn == null || bundle.markupBps == null) {
    return <span className="block text-xs text-amber-700">Typed by hand: not derived yet</span>;
  }
  const slipped = bundle.liveMarkupBps != null && bundle.liveMarkupBps < bundle.markupBps - SLIPPED_BPS;
  return (
    <span className={`block text-xs ${slipped ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
      ₦{(bundle.sourcingNgn / 100).toLocaleString('en-NG')} + {pctLabel(bundle.markupBps)}
      {bundle.liveMarkupBps != null && (
        <> · earning {pctLabel(bundle.liveMarkupBps)} today{slipped ? ': republish' : ''}</>
      )}
    </span>
  );
}

/**
 * A cost-stack bundle: the naira it was priced on (goods + High band fee +
 * packaging), the target platform share, and what it earns today. Red once the FX buffer is used up (the daily alert's rule).
 */
function StackNote({ bundle }: { bundle: AdminBundle }) {
  const costs = (bundle.sourcingNgn ?? 0) + (bundle.fulfilmentFeeNgn ?? 0) + (bundle.packagingNgn ?? 0);
  const slipped = bundle.livePlatformBps != null && bundle.livePlatformBps < bundle.platformBps!;
  return (
    <span className={`block text-xs ${slipped ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
      Costs ₦{(costs / 100).toLocaleString('en-NG')} · platform {pctLabel(bundle.platformBps!)}
      {bundle.livePlatformBps != null && (
        <> · keeping {pctLabel(bundle.livePlatformBps)} today{slipped ? ': republish' : ''}</>
      )}
    </span>
  );
}
