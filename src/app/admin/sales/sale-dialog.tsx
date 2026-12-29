'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Search, X } from 'lucide-react';
import {
  createSaleSchema,
  formatMoney,
  salePrice,
  LEGACY_SALE_PERCENT_MAX,
  SALE_MAX_DAYS,
  SALE_NAME_MAX,
  SALE_PERCENT_MAX,
  SALE_PERCENT_MIN,
  type AdminSale,
  type SaleRefusal,
} from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdminBundles, useCheckSale, useCreateSale, useUpdateSale } from '@/hooks/use-admin';
import { fromLocalInput, toLocalInput } from './sale-dates';

interface BundleOption {
  id: string;
  name: string;
  price: number;
  isActive: boolean;
}

/**
 * Create or edit a sale: its name, one percent, an optional start, an end, and
 * the bundles in it. Every change is checked by the API as you go
 * (POST /admin/sales/check), so a refusal (below cost, already in another
 * sale) shows on the bundle's row before anything is saved. Saving is all or
 * nothing.
 */
export function SaleDialog({
  sale,
  open,
  onOpenChange,
}: {
  /** The sale to edit, with its bundles; null to create one. */
  sale: AdminSale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useCreateSale();
  const update = useUpdateSale();
  const check = useCheckSale();

  const ended = sale?.status === 'ENDED';
  const started = sale ? sale.status !== 'SCHEDULED' : false;

  const [name, setName] = useState('');
  const [percent, setPercent] = useState('20');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [selected, setSelected] = useState<Map<string, BundleOption>>(new Map());
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Reset to the sale (or a blank form) each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setName(sale?.name ?? '');
    setPercent(String(sale?.percent ?? 20));
    setStartsAt(sale ? toLocalInput(sale.startsAt) : '');
    setEndsAt(sale ? toLocalInput(sale.endsAt) : '');
    setSelected(new Map((sale?.bundles ?? []).map((b) => [b.id, { id: b.id, name: b.name, price: b.price, isActive: b.isActive }])));
    setSearch('');
    setError(null);
    check.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sale?.id]);

  const { data: bundlePage, isFetching } = useAdminBundles(1, 100, search);
  const options: BundleOption[] = bundlePage?.data ?? [];

  // What the API would send for these terms, or why they cannot be sent yet.
  const draft = useMemo(() => {
    const parsed = createSaleSchema.safeParse({
      name: name || 'Draft',
      percent: Number(percent),
      startsAt: startsAt ? fromLocalInput(startsAt) : undefined,
      endsAt: endsAt ? fromLocalInput(endsAt) : '',
      bundleIds: [...selected.keys()],
    });
    return parsed.success ? parsed.data : null;
  }, [name, percent, startsAt, endsAt, selected]);

  // Re-check a moment after the terms stop changing.
  useEffect(() => {
    if (!open || !draft || ended) return;
    const timer = setTimeout(() => {
      check.mutate({
        saleId: sale?.id,
        percent: draft.percent,
        // A running sale keeps its start; the check measures from it.
        startsAt: started && sale ? sale.startsAt : draft.startsAt,
        endsAt: draft.endsAt,
        bundleIds: draft.bundleIds,
      });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft?.percent, draft?.startsAt, draft?.endsAt, draft?.bundleIds.join(',')]);

  const refusals = check.data?.refusals ?? [];
  const refusalFor = (id: string) => refusals.filter((r) => r.bundleId === id);

  const toggle = (b: BundleOption) => {
    const next = new Map(selected);
    if (next.has(b.id)) next.delete(b.id);
    else next.set(b.id, b);
    setSelected(next);
  };

  const save = async () => {
    setError(null);
    const parsed = createSaleSchema.safeParse({
      name,
      percent: Number(percent),
      startsAt: startsAt ? fromLocalInput(startsAt) : undefined,
      endsAt: endsAt ? fromLocalInput(endsAt) : '',
      bundleIds: [...selected.keys()],
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the sale details');
      return;
    }
    try {
      if (!sale) {
        await create.mutateAsync(parsed.data);
      } else {
        const terms: Record<string, unknown> = {};
        if (parsed.data.name !== sale.name) terms.name = parsed.data.name;
        if (!ended) {
          if (parsed.data.percent !== sale.percent) terms.percent = parsed.data.percent;
          if (!started && parsed.data.startsAt && parsed.data.startsAt !== sale.startsAt) terms.startsAt = parsed.data.startsAt;
          if (parsed.data.endsAt !== sale.endsAt) terms.endsAt = parsed.data.endsAt;
        }
        const before = (sale.bundles ?? []).map((b) => b.id).sort().join(',');
        const after = [...parsed.data.bundleIds].sort().join(',');
        await update.mutateAsync({
          id: sale.id,
          terms,
          bundleIds: !ended && before !== after ? parsed.data.bundleIds : undefined,
        });
      }
      onOpenChange(false);
    } catch {
      // The hook shows the API's reason.
    }
  };

  const saving = create.isPending || update.isPending;
  const pct = Number(percent);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{sale ? `Edit "${sale.name}"` : 'New sale'}</DialogTitle>
        </DialogHeader>
        {ended && (
          <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            This sale has ended. Only its name can change; start a new sale to run it again.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="sale-name">Name, shown to customers</Label>
            <Input
              id="sale-name"
              value={name}
              maxLength={SALE_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder="Black Friday"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sale-percent">Percent off</Label>
            <Input
              id="sale-percent"
              type="number"
              inputMode="numeric"
              min={SALE_PERCENT_MIN}
              max={SALE_PERCENT_MAX}
              step={1}
              value={percent}
              disabled={ended}
              onChange={(e) => setPercent(e.target.value)}
            />
          </div>
          <div className="hidden sm:block" />
          <div className="space-y-1.5">
            <Label htmlFor="sale-start">Starts</Label>
            <Input
              id="sale-start"
              type="datetime-local"
              value={startsAt}
              disabled={started}
              onChange={(e) => setStartsAt(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {started ? 'Started: this cannot change.' : 'Leave empty to start as soon as it is saved.'}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sale-end">Ends</Label>
            <Input id="sale-end" type="datetime-local" value={endsAt} disabled={ended} onChange={(e) => setEndsAt(e.target.value)} />
            <p className="text-xs text-muted-foreground">Your local time. At most {SALE_MAX_DAYS} days long.</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label>Bundles in this sale ({selected.size})</Label>
            {check.isPending && <span className="text-xs text-muted-foreground">Checking…</span>}
          </div>
          <p className="text-xs text-muted-foreground">
            A bundle can be in one sale at a time and never below cost. Bundles without a cost breakdown can be at
            most {LEGACY_SALE_PERCENT_MAX}% off.
          </p>

          {selected.size > 0 && (
            <ul className="space-y-1 rounded-md border p-2">
              {[...selected.values()].map((b) => (
                <BundleRow
                  key={b.id}
                  bundle={b}
                  percent={pct}
                  refusals={refusalFor(b.id)}
                  checked
                  disabled={ended}
                  onToggle={() => toggle(b)}
                />
              ))}
            </ul>
          )}

          {!ended && (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find bundles to add"
                  aria-label="Find bundles to add"
                  className="pl-9"
                />
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const next = new Map(selected);
                    for (const b of options) if (b.isActive) next.set(b.id, b);
                    setSelected(next);
                  }}
                >
                  Add all {search ? 'matching' : 'listed'} live bundles
                </Button>
              </div>
              <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
                {isFetching && !options.length ? (
                  <li className="flex justify-center py-4"><Spinner size="sm" /></li>
                ) : (
                  options
                    .filter((b) => !selected.has(b.id))
                    .map((b) => (
                      <BundleRow
                        key={b.id}
                        bundle={b}
                        percent={pct}
                        refusals={[]}
                        checked={false}
                        disabled={!b.isActive}
                        onToggle={() => toggle(b)}
                      />
                    ))
                )}
              </ul>
            </>
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {refusals.length > 0 && (
          <p className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {refusals.length === 1 ? 'One bundle' : `${refusals.length} bundles`} cannot be in this sale as it stands.
            Lower the percent, change the dates or remove {refusals.length === 1 ? 'it' : 'them'}.
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving || (!ended && (refusals.length > 0 || check.isPending))}>
            {saving ? <Spinner size="sm" /> : sale ? 'Save changes' : 'Create sale'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BundleRow({
  bundle,
  percent,
  refusals,
  checked,
  disabled,
  onToggle,
}: {
  bundle: BundleOption;
  percent: number;
  refusals: SaleRefusal[];
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const valid = Number.isInteger(percent) && percent >= SALE_PERCENT_MIN && percent <= SALE_PERCENT_MAX;
  return (
    <li className={`rounded px-2 py-1.5 text-sm ${refusals.length ? 'bg-red-50' : 'hover:bg-muted/50'}`}>
      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
          aria-label={`${checked ? 'Remove' : 'Add'} ${bundle.name}`}
          className="h-4 w-4 accent-primary"
        />
        <span className="min-w-0 flex-1 truncate">
          {bundle.name}
          {!bundle.isActive && <span className="ml-2 text-xs text-muted-foreground">(hidden from the shop)</span>}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {formatMoney(bundle.price, 'USD')}
          {valid && <> → <span className="font-medium text-foreground">{formatMoney(salePrice(bundle.price, percent), 'USD')}</span></>}
        </span>
        {checked && !disabled && (
          <button type="button" onClick={onToggle} aria-label={`Remove ${bundle.name}`} className="text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {refusals.map((r) => (
        <p key={r.reason} className="ml-7 mt-0.5 text-xs text-red-700">{r.message}</p>
      ))}
    </li>
  );
}
