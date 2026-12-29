'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Clock } from 'lucide-react';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useUserCurrency } from '@/hooks/use-exchange-rates';
import { formatCurrency, salePrice } from '@luvngift/shared';
import { SaleBadge, WasPrice, useLiveSale } from '@/components/bundles/sale-price';
import type { Bundle } from '@luvngift/shared';
import { formatDeliveryRange } from '@luvngift/shared';
import { RatingSummary } from '@/components/reviews/rating-summary';
import { bundleItemsHref } from '@/lib/bundle-links';

interface BundleCardProps {
  // deliveryWindowDays is supplied by the API alongside the bundle, so no page
  // needs a separate fetch for it.
  bundle: Bundle & { deliveryWindowDays?: number };
}

export function BundleCard({ bundle }: BundleCardProps) {
  const { currency, convert, ready } = useUserCurrency();
  const sale = useLiveSale(bundle.sale);
  const money = (usdCents: number) => formatCurrency(convert(usdCents), currency as any);
  const displayPrice = ready ? money(sale ? salePrice(bundle.price, sale.percent) : bundle.price) : null;

  return (
    // The whole card opens the bundle: the "View bundle" link stretches over it
    // (after:inset-0), and "+N more" sits above that layer with its own link.
    <Card className="relative flex flex-col overflow-hidden hover:shadow-md transition-shadow">
      <div className="relative aspect-video bg-muted">
        {bundle.images?.[0] ? (
          <Image
            src={bundle.images[0]}
            alt={bundle.name}
            fill
            className="object-cover"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl select-none">🎁</div>
        )}
      </div>

      <CardContent className="flex-1 p-4 space-y-2">
        {sale && <SaleBadge sale={sale} />}
        <h3 className="font-semibold text-base leading-tight">{bundle.name}</h3>
        {/* Embedded by the API; nothing renders until a review is approved. */}
        <RatingSummary rating={bundle.rating} className="text-xs" />
        <p className="text-sm text-muted-foreground line-clamp-2">{bundle.description}</p>

        <div className="flex flex-wrap gap-1 pt-1">
          {bundle.items?.slice(0, 3).map((item) => (
            <Badge key={item.id} variant="secondary" className="text-xs">
              {item.name}
            </Badge>
          ))}
          {(bundle.items?.length ?? 0) > 3 && (
            <Link
              href={bundleItemsHref(bundle.slug)}
              aria-label={`See all ${bundle.items.length} items in ${bundle.name}`}
              className="relative z-10 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Badge
                variant="outline"
                className="text-xs text-primary hover:bg-primary/5 hover:underline"
              >
                +{bundle.items.length - 3} more
              </Badge>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1 text-xs text-muted-foreground pt-1">
          <Clock className="h-3 w-3" />
          <span>
            Est. {formatDeliveryRange(bundle.estimatedDeliveryDays, bundle.deliveryWindowDays)}
          </span>
        </div>
      </CardContent>

      <CardFooter className="flex items-center justify-between p-4 pt-0">
        <span className="flex flex-col">
          <span className="flex items-baseline gap-2 text-lg font-bold">
            {displayPrice ?? <span className="inline-block h-5 w-16 animate-pulse rounded bg-muted" />}
            {sale && ready && <WasPrice text={money(bundle.price)} />}
          </span>
          {/* No delivery fee exists in the system — total is subtotal + tax.
              Saying so removes the buyer's main unanswered question at this
              point. If a delivery fee is ever introduced, this line and the
              one on the review step must change together. */}
          <span className="text-muted-foreground text-xs">Delivery included</span>
        </span>
        <Button size="sm" asChild>
          <Link href={`/bundles/${bundle.slug}`} className="after:absolute after:inset-0">
            View bundle
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
