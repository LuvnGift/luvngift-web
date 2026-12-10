import { z } from 'zod';
import { BUNDLE_LINES_MAX, BUNDLE_LINE_QUANTITY_MAX, type BundleLine } from '@luvngift/shared';
import type { AdminCatalogueItem } from '@/hooks/use-admin';

/** The admin bundle form: details plus catalogue lines. */
/**
 * One line as typed: a catalogue item plus the text customers read. Limits come
 * from bundleLineSchema in @luvngift/shared; `toBundleLines` converts the form
 * to that wire shape. A legacy line has no catalogue item until admin picks one.
 */
const bundleItemSchema = z.object({
  customItemId: z.string().min(1, 'Choose this item from the catalogue'),
  name: z.string().trim().min(2, 'Item name must be at least 2 characters').max(100),
  description: z.string().trim().max(500).optional(),
  quantity: z.coerce
    .number()
    .int()
    .min(1, 'Quantity must be at least 1')
    .max(BUNDLE_LINE_QUANTITY_MAX, `At most ${BUNDLE_LINE_QUANTITY_MAX}`),
});

/** Form lines → the API's catalogue lines (bundleLinesSchema). */
export const toBundleLines = (items: BundleFormValues['items']): BundleLine[] =>
  items.map((item) => ({
    customItemId: item.customItemId,
    quantity: Number(item.quantity),
    name: item.name,
    description: item.description || undefined,
  }));

export const bundleFormSchema = z.object({
  occasionId: z.string().min(1, 'Occasion is required'),
  name: z.string().trim().min(3, 'Name must be at least 3 characters').max(100),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  estimatedDeliveryDays: z.coerce.number().int().min(1).max(30, 'Cannot exceed 30 days'),
  images: z.array(z.object({ url: z.string().url('Must be a valid URL') })).min(1, 'At least one image required'),
  items: z
    .array(bundleItemSchema)
    .min(1, 'At least one item required')
    .max(BUNDLE_LINES_MAX, `At most ${BUNDLE_LINES_MAX} different items`)
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, i) => {
        if (item.customItemId && seen.has(item.customItemId)) {
          ctx.addIssue({ code: 'custom', path: [i, 'customItemId'], message: 'Already in this bundle: raise its quantity instead' });
        }
        seen.add(item.customItemId);
      });
    }),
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

export type BundleFormValues = z.infer<typeof bundleFormSchema>;

type CatalogueCost = Pick<AdminCatalogueItem, 'id' | 'price' | 'currency' | 'isActive'>;

/** Only active, naira-costed items can go in a bundle: the API refuses anything else. */
export const usable = <T extends CatalogueCost>(i: T | undefined): i is T =>
  !!i && i.isActive && i.currency === 'NGN';

/**
 * Catalogue cost of the lines, in kobo: the bundle's goods line when it is
 * priced. Null while any line has no catalogue item, or one that is unusable.
 */
export function linesCost(
  lines: Pick<BundleFormValues['items'][number], 'customItemId' | 'quantity'>[],
  catalogue: CatalogueCost[],
): number | null {
  const byId = new Map(catalogue.map((i) => [i.id, i]));
  let total = 0;
  for (const line of lines) {
    const item = byId.get(line.customItemId);
    if (!usable(item)) return null;
    total += item.price * (Number(line.quantity) || 0);
  }
  return total;
}
