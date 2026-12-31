import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { isKnownErrorPageCode, readErrorPageParams, type KnownErrorPageCode } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { GoBackButton } from './go-back-button';

export const metadata: Metadata = {
  // The root layout's template adds " | Luvngift".
  title: 'Something went wrong',
  robots: { index: false, follow: false },
};

interface Copy {
  title: string;
  body: string;
  /** Where the person most likely wants to go next. */
  next?: { label: string; href: string };
}

const ORDERS = { label: 'Go to my orders', href: '/orders' };

/** Wording for the codes the API sends here; every other code gets GENERIC. */
const COPY: Record<KnownErrorPageCode, Copy> = {
  INVOICE_UNAVAILABLE: {
    title: "We couldn't fetch your invoice",
    body: "Your invoice is safe; we just couldn't get it from storage right now. Please try again in a few minutes from your order.",
    next: ORDERS,
  },
  INVOICE_LINK_EXPIRED: {
    title: 'This download link has expired',
    body: 'Invoice links only work for a few minutes. Open your order and download the invoice again.',
    next: ORDERS,
  },
  TOO_MANY_REQUESTS: {
    title: 'Too many tries',
    body: 'Please wait a few minutes, then try again.',
  },
};

const GENERIC: Copy = {
  title: 'Oops, something went wrong',
  body: 'Please try again. If it keeps happening, contact us and quote the reference below so we can find out what happened.',
};

/**
 * Where the API sends a browser when a link opened as a page fails (an invoice
 * download), so nobody sees a raw JSON error. Only a code and a request id
 * reach it, and `readErrorPageParams` drops anything not shaped like one, so a
 * crafted link cannot put its own words on our page.
 */
export default async function ErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[]; ref?: string | string[] }>;
}) {
  // Next 15 passes searchParams as a Promise.
  const { code, ref } = readErrorPageParams(await searchParams);
  const copy = isKnownErrorPageCode(code) ? COPY[code] : GENERIC;

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center sm:py-28">
      <div className="mb-6 rounded-2xl bg-muted p-5">
        <AlertTriangle className="h-10 w-10 text-muted-foreground" aria-hidden />
      </div>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{copy.title}</h1>
      <p className="mt-3 text-muted-foreground">{copy.body}</p>

      {(code || ref) && (
        <dl className="mt-6 rounded-lg border bg-muted/40 px-4 py-3 text-left text-xs text-muted-foreground">
          {code && (
            <div className="flex gap-2">
              <dt>Error code:</dt>
              <dd className="font-mono text-foreground">{code}</dd>
            </div>
          )}
          {ref && (
            <div className="flex gap-2">
              <dt>Reference:</dt>
              <dd className="select-all break-all font-mono text-foreground">{ref}</dd>
            </div>
          )}
        </dl>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <GoBackButton />
        {copy.next && (
          <Button asChild>
            <Link href={copy.next.href}>{copy.next.label}</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href="/contact">Contact us</Link>
        </Button>
      </div>
    </div>
  );
}
