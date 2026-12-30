import type { Metadata } from 'next';

type OpenGraph = NonNullable<Metadata['openGraph']>;
type Twitter = NonNullable<Metadata['twitter']>;

/**
 * The picture shown when a page is shared (WhatsApp, Facebook, X, iMessage).
 *
 * Next.js REPLACES the parent's `openGraph` and `twitter` objects when a page sets
 * its own; it does not merge them. So every page that customised its share title
 * silently lost this image, and shared links showed no picture (19 pages, found
 * 2026-12-30). Build both objects with the helpers below:
 * `share-metadata.test.ts` fails when a page sets either one by hand.
 */
export const SHARE_IMAGE = {
  url: '/images/luvngift.png',
  width: 1200,
  height: 630,
  alt: 'Luvngift — Gift delivery to Nigeria',
};

/** A page's Open Graph tags, keeping the site-wide defaults it would otherwise lose. */
export function openGraphFor(page: OpenGraph): OpenGraph {
  return {
    type: 'website',
    siteName: 'Luvngift',
    locale: 'en_US',
    ...page,
    // After the spread: a page passing `images: undefined` still gets the default.
    images: page.images ?? [SHARE_IMAGE],
  };
}

/** A page's X / Twitter card, keeping the site-wide image. */
export function twitterFor(page: Twitter): Twitter {
  return {
    card: 'summary_large_image',
    ...page,
    images: page.images ?? [SHARE_IMAGE.url],
  };
}
