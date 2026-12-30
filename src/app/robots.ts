import type { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.luvngift.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin',
          '/admin/',
          '/account',
          '/orders',
          '/auth/',
          '/api/',
          // Vendor links carry a working credential in the path. They must
          // never be indexed; the pages also send `noindex, nofollow`.
          '/vendor/orders/',
          '/vendor/bank-details/',
          // Unsubscribe links carry the email's token in the path.
          '/unsubscribe/',
          // Where a failed link (an invoice download) lands; also noindex.
          '/error',
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
