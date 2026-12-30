import type { Metadata } from 'next';
import { openGraphFor, twitterFor } from '@/lib/share-metadata';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.luvngift.com';
const PAGE_URL = `${BASE_URL}/custom`;
const TITLE = 'Build a Custom Gift for Someone in Nigeria';
const DESCRIPTION =
  'Tell us the gift you have in mind. We source it in Nigeria and send you a quote to ' +
  'approve before anything is charged. Pay in CAD, USD or GBP.';

/**
 * Metadata for /custom lives here because page.tsx is a client component (the gift
 * builder), and a client component cannot export metadata. Without this the page
 * inherited the home page's title, description AND canonical URL, which told Google
 * that /custom was a copy of the home page.
 */
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PAGE_URL },
  openGraph: openGraphFor({ title: TITLE, description: DESCRIPTION, url: PAGE_URL }),
  twitter: twitterFor({ title: TITLE, description: DESCRIPTION }),
};

export default function CustomGiftLayout({ children }: { children: React.ReactNode }) {
  return children;
}
