/** The bundle page's "What's included" anchor. Arriving on it opens the full list. */
export const BUNDLE_ITEMS_ANCHOR = 'whats-included';

/** A bundle's page, scrolled to its full item list (the card's "+N more"). */
export function bundleItemsHref(slug: string): string {
  return `/bundles/${slug}#${BUNDLE_ITEMS_ANCHOR}`;
}
