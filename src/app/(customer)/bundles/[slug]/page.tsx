import { TrackOnView } from '@/components/analytics/track-on-view';
import { bundleItem } from '@/lib/analytics-items';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock } from 'lucide-react';
import { BackLink } from '@/components/layout/back-link';
import { PurchasePanel } from './purchase-panel';
import { BundleItemsList } from './bundle-items-list';
import { BundleGallery } from './bundle-gallery';
import { FaqSection } from '@/components/seo/faq-section';
import { fetchResourceOrNull, serverApiHeaders } from '@/lib/api-fetch';
import { formatDeliveryRange, isSaleLive, salePrice } from '@luvngift/shared';
import { CACHE_TAGS, CACHE_FALLBACK_SECONDS } from '@luvngift/shared';
import type { FAQ } from '@/content/faqs';
import type { Bundle } from '@luvngift/shared';
import { RatingSummary } from '@/components/reviews/rating-summary';
import { BundleReviews } from '@/components/reviews/bundle-reviews';
import { aggregateRatingFor } from '@/lib/review-jsonld';
import { openGraphFor, twitterFor } from '@/lib/share-metadata';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.luvngift.com';
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

// The installed @luvngift/shared types may not yet include the SEO fields; the
// API returns them on the bundle record.
type BundleWithSeo = Bundle & {
  seoBody?: string | null;
  faqs?: FAQ[] | null;
  // Embedded by the API so this prerendered route needs no second fetch.
  deliveryWindowDays?: number;
};

// Next.js dedupes identical fetch() calls within a single render, so calling this
// from generateMetadata and the page component results in one network request.
// Returns null ONLY when the API genuinely answers 404. Every other failure
// throws, so an API blip can never be cached as a 404 on a real bundle.
// See lib/api-fetch.ts for why that distinction matters.
async function fetchBundle(slug: string): Promise<BundleWithSeo | null> {
  return fetchResourceOrNull<BundleWithSeo>(`${API_URL}/api/v1/bundles/${slug}`, {
    next: {
      revalidate: CACHE_FALLBACK_SECONDS,
      tags: [CACHE_TAGS.bundles, CACHE_TAGS.bundle(slug)],
    },
  });
}

export async function generateStaticParams() {
  try {
    const res = await fetch(`${API_URL}/api/v1/bundles?limit=200&isActive=true`, { headers: serverApiHeaders() });
    if (!res.ok) return [];
    const json = await res.json();
    const bundles: { slug: string }[] = json.data?.bundles ?? json.data ?? [];
    return bundles.map((b) => ({ slug: b.slug }));
  } catch {
    return [];
  }
}

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const bundle = await fetchBundle(slug);

  if (!bundle) {
    return { title: 'Bundle Not Found' };
  }

  const title = `${bundle.name} — Gift Bundle to Nigeria`;
  const image = bundle.images?.[0];
  const description =
    bundle.description ??
    `Send the ${bundle.name} gift bundle to Nigeria. Curated and delivered by Luvngift.`;

  return {
    title,
    description,
    alternates: { canonical: `${BASE_URL}/bundles/${slug}` },
    openGraph: openGraphFor({
      title,
      description,
      url: `${BASE_URL}/bundles/${slug}`,
      type: 'website',
      images: image ? [{ url: image, width: 1200, height: 630, alt: bundle.name }] : undefined,
    }),
    // Without its own image the card would show the site logo, not the bundle.
    twitter: twitterFor({ title, description, images: image ? [image] : undefined }),
  };
}

export default async function BundleDetailPage({ params }: Props) {
  const { slug } = await params;
  const bundle = await fetchBundle(slug);

  // Render a real 404 (not a soft-404) when the bundle doesn't exist.
  if (!bundle) {
    notFound();
  }


  // While a sale runs, the Offer is the sale price, valid until the sale ends
  // (the cache is purged then). Otherwise Google wants an explicit date; ~1 year out.
  const sale = isSaleLive(bundle.sale) ? bundle.sale! : null;
  const priceValidUntil = (sale ? new Date(sale.endsAt) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000))
    .toISOString()
    .slice(0, 10);

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: bundle.name,
    description: bundle.description,
    image: bundle.images?.[0],
    url: `${BASE_URL}/bundles/${slug}`,
    brand: { '@type': 'Brand', name: 'Luvngift' },
    // Present only once a review is approved; the same figures are on the page.
    aggregateRating: aggregateRatingFor(bundle.rating),
    offers: {
      '@type': 'Offer',
      // Bundle prices are stored in the bundle's own currency (CAD/USD/GBP),
      // not NGN — the recipient is in Nigeria but the buyer pays in their currency.
      // Catalogue prices are stored in USD — `orders.service` runs them through
      // `convertFromUSD` at checkout — but `Bundle.currency` defaults to CAD in
      // the schema and is never used for pricing. Reading it here published the
      // wrong currency to Google for every bundle, understating each price by
      // the USD→CAD spread in rich results.
      priceCurrency: 'USD',
      price: ((sale ? salePrice(bundle.price, sale.percent) : bundle.price) / 100).toFixed(2),
      priceValidUntil,
      availability: 'https://schema.org/InStock',
      url: `${BASE_URL}/bundles/${slug}`,
    },
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
      { '@type': 'ListItem', position: 2, name: 'Occasions', item: `${BASE_URL}/occasions` },
      { '@type': 'ListItem', position: 3, name: bundle.name, item: `${BASE_URL}/bundles/${slug}` },
    ],
  };

  return (
    <div className="container mx-auto px-4 py-10 max-w-5xl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <BackLink
        fallbackHref="/occasions"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
      />

      {/* Header — full width, so the picture and the buying column below start
          level. Server-rendered so Google indexes the full product copy. */}
      <div className="mb-6 space-y-2">
        <h1 className="text-2xl font-bold md:text-3xl">{bundle.name}</h1>
        {/* From the bundle payload: no extra fetch on this prerendered page. */}
        <RatingSummary rating={bundle.rating} href="#reviews" />
        <p className="max-w-3xl text-muted-foreground">{bundle.description}</p>
        <div className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
          <Clock className="h-4 w-4" />
          <span>
            Estimated delivery:{' '}
            {formatDeliveryRange(bundle.estimatedDeliveryDays, bundle.deliveryWindowDays)}
          </span>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-10">
        {/* Photos — server-rendered (alt text, LCP); thumbnails swap the main one. */}
        <BundleGallery images={bundle.images ?? []} name={bundle.name} />

        {/* Price and checkout first, so they are never pushed down by a long
            item list. The panel is a client island (currency, Stripe). */}
        <div className="space-y-6">
          <PurchasePanel bundle={bundle} />
          <TrackOnView
            event="view_item"
            params={{ currency: 'USD', value: bundle.price / 100, items: [bundleItem(bundle, bundle.price / 100)] }}
          />
          {bundle.items?.length > 0 && <BundleItemsList items={bundle.items} />}
        </div>
      </div>

      {/* Long-form SEO copy — server-rendered, admin-editable */}
      {bundle.seoBody && (
        <section className="mt-12 rounded-xl border bg-muted/40 p-6 md:p-8">
          <h2 className="text-lg font-semibold mb-3">About this gift</h2>
          <div className="space-y-4 text-[15px] leading-7 text-foreground/80">
            {bundle.seoBody
              .split(/\n+/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((para, i) => (
                <p key={i}>{para}</p>
              ))}
          </div>
        </section>
      )}

      <BundleReviews bundleId={bundle.id} rating={bundle.rating} />

      {bundle.faqs && bundle.faqs.length > 0 && (
        <FaqSection
          faqs={bundle.faqs}
          title="Frequently asked questions"
          className="mt-12"
        />
      )}
    </div>
  );
}
