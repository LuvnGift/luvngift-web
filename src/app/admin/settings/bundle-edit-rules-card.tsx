'use client';

import { useEffect, useState } from 'react';
import { bundleEditRulesSchema } from '@luvngift/shared';
import { useBundleEditRules, useUpdateBundleEditRules } from '@/hooks/use-admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FloatingInput } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';

/**
 * Customers editing bundles: on/off, the lowest an edited bundle may cost (as
 * a % of the published price), and the most of one item. Bounds come from
 * `bundleEditRulesSchema` in @luvngift/shared, the API's own.
 */
export function BundleEditRulesCard() {
  const { data, isLoading } = useBundleEditRules();
  const update = useUpdateBundleEditRules();
  const [enabled, setEnabled] = useState(true);
  const [minPricePercent, setMinPrice] = useState('');
  const [maxQuantity, setMaxQuantity] = useState('');

  useEffect(() => {
    if (!data) return;
    setEnabled(data.enabled);
    setMinPrice(String(data.minPricePercent));
    setMaxQuantity(String(data.maxQuantity));
  }, [data]);

  const payload = { enabled, minPricePercent: Number(minPricePercent), maxQuantity: Number(maxQuantity) };
  const valid = minPricePercent !== '' && maxQuantity !== '' && bundleEditRulesSchema.safeParse(payload).success;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Customers editing bundles</CardTitle>
        <p className="text-sm text-muted-foreground">
          Customers can remove items from a bundle, change quantities and add items from the catalogue. An edited
          bundle is priced like you price one (catalogue cost, fulfilment fee, packaging and platform share at
          today&apos;s rate) and that price applies to that order only. Bundles whose items are not all linked to
          the catalogue, or still priced the old way, cannot be edited.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : (
          <>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              Let customers edit bundles
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <FloatingInput
                id="bundle-edit-min-price"
                label="Lowest price (% of the bundle's price)"
                inputMode="numeric"
                value={minPricePercent}
                onChange={(e) => setMinPrice(e.target.value)}
                note="An edit priced below this is refused, so a bundle cannot be cut to one item. 0–100."
              />
              <FloatingInput
                id="bundle-edit-max-quantity"
                label="Most of any one item"
                inputMode="numeric"
                value={maxQuantity}
                onChange={(e) => setMaxQuantity(e.target.value)}
                note="A quantity the bundle already holds is always allowed. 1–50."
              />
            </div>
            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Defaults: on, {data?.defaults.minPricePercent}% minimum, {data?.defaults.maxQuantity} of one item.
              </p>
              <Button className="shrink-0" disabled={update.isPending || !valid} onClick={() => update.mutate(payload)}>
                {update.isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
