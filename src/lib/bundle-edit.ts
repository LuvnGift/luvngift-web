import {
  editedBundleLinesSchema,
  isSameBundle,
  maxQuantityFor,
  type BundleItem,
  type EditedBundleLine,
} from '@luvngift/shared';
import { PENDING_CHECKOUT_MAX_AGE_MS } from './pending-checkout';

/**
 * A customer's edit of a bundle, as the bundle page holds it. The API prices
 * it (POST /bundles/:id/quote) and checkout sends it with the quoted price;
 * nothing here works out money.
 */

/** Is this the published bundle, unchanged? */
export const isUnedited = (items: BundleItem[], lines: EditedBundleLine[]) => isSameBundle(items, lines);

/** The most of one item the customer may choose here. */
export const maxFor = (items: BundleItem[], customItemId: string, maxQuantity: number) =>
  maxQuantityFor(items, customItemId, maxQuantity);

export {
  addOneOf as addOne,
  linesOf,
  setLineQuantity as setQuantity,
} from '@luvngift/shared';

/**
 * The edit is kept in the browser so it survives a sign-in (which may happen
 * in a new tab, after a verification email). It holds item ids and quantities
 * only, never a price: the price is quoted again when the page reopens.
 */
const storageKey = (bundleId: string) => `luvngift.bundleEdit.${bundleId}`;

export function saveEdit(bundleId: string, lines: EditedBundleLine[] | null): void {
  try {
    if (!lines) localStorage.removeItem(storageKey(bundleId));
    else localStorage.setItem(storageKey(bundleId), JSON.stringify({ lines, savedAt: Date.now() }));
  } catch {
    // Storage full or blocked: the edit just won't survive a reload.
  }
}

export function loadEdit(bundleId: string, now = Date.now()): EditedBundleLine[] | null {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(bundleId)) ?? 'null');
    if (!raw || typeof raw.savedAt !== 'number' || now - raw.savedAt > PENDING_CHECKOUT_MAX_AGE_MS) return null;
    const parsed = editedBundleLinesSchema.safeParse(raw.lines);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
