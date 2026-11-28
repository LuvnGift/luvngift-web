'use client';

import { useState, useEffect } from 'react';
import {
  useAdminExchangeRates,
  useUpdateExchangeRates,
  useDeliveryWindow,
  useUpdateDeliveryWindow,
  useSubscriptionRules,
  useUpdateSubscriptionRules,
} from '@/hooks/use-admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { FulfilmentRulesCard } from './fulfilment-rules-card';
import { subscriptionRulesSchema } from '@luvngift/shared';

const SECTIONS = [
  { id: 'exchange-rates', label: 'Exchange rates' },
  { id: 'delivery-window', label: 'Delivery window' },
  { id: 'fulfilment', label: 'Fulfilment partners' },
  { id: 'subscription-pricing', label: 'Subscription pricing' },
];

export default function AdminSettingsPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage platform-wide configuration.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-6 space-y-1 text-sm">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="block rounded-md px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <div className="grid items-start gap-6 xl:grid-cols-5">
            <section id="exchange-rates" className="scroll-mt-6 xl:col-span-3">
              <ExchangeRatesCard />
            </section>
            <section id="delivery-window" className="scroll-mt-6 xl:col-span-2">
              <DeliveryWindowCard />
            </section>
          </div>
          <section id="fulfilment" className="scroll-mt-6">
            <FulfilmentRulesCard />
          </section>
          <section id="subscription-pricing" className="scroll-mt-6">
            <SubscriptionRulesCard />
          </section>
        </div>
      </div>
    </div>
  );
}

type RateCode = 'GBP' | 'CAD' | 'NGN';

function ExchangeRatesCard() {
  const { data, isLoading } = useAdminExchangeRates();
  const update = useUpdateExchangeRates();

  const [gbp, setGbp] = useState('');
  const [cad, setCad] = useState('');
  const [ngn, setNgn] = useState('');

  // Pre-fill inputs with current admin-set values when data loads
  useEffect(() => {
    if (!data) return;
    if (data.sources.GBP === 'admin') setGbp(String(data.GBP));
    if (data.sources.CAD === 'admin') setCad(String(data.CAD));
    if (data.sources.NGN === 'admin' && data.NGN) setNgn(String(data.NGN));
  }, [data]);

  const handleSave = () => {
    update.mutate({
      GBP: gbp ? parseFloat(gbp) : null,
      CAD: cad ? parseFloat(cad) : null,
      NGN: ngn ? parseFloat(ngn) : null,
    });
  };

  const handleClear = (currency: RateCode) => {
    ({ GBP: setGbp, CAD: setCad, NGN: setNgn })[currency]('');
    update.mutate({ [currency]: null });
  };

  const rates: {
    code: RateCode;
    label: string;
    value: string;
    set: (v: string) => void;
    current: string;
    step: string;
    min: string;
    placeholder: string;
  }[] = [
    {
      code: 'CAD', label: 'CAD', value: cad, set: setCad, step: '0.0001', min: '0',
      current: data ? `CA$${data.CAD.toFixed(4)}` : '—',
      placeholder: data ? `Live: ${data.CAD.toFixed(4)}` : '',
    },
    {
      code: 'GBP', label: 'GBP', value: gbp, set: setGbp, step: '0.0001', min: '0',
      current: data ? `£${data.GBP.toFixed(4)}` : '—',
      placeholder: data ? `Live: ${data.GBP.toFixed(4)}` : '',
    },
    {
      code: 'NGN', label: 'NGN', value: ngn, set: setNgn, step: '0.01', min: '100',
      current: data?.NGN ? `₦${data.NGN.toLocaleString('en-NG')}` : 'Unavailable',
      placeholder: data?.NGN ? `Live: ${data.NGN}` : 'e.g. 1500',
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Exchange rates</CardTitle>
        <p className="text-sm text-muted-foreground">
          Override live rates with fixed values. Leave blank to use live rates from open.er-api.com.
          CAD and GBP set what buyers in Canada and the UK see. The naira rate converts sourcing
          costs to US$ when you publish subscription prices.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {rates.map((r) => {
                const adminSet = data?.sources[r.code] === 'admin';
                return (
                  <div key={r.code} className="space-y-3 rounded-lg border bg-muted/30 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">1 USD =</p>
                        <p className="truncate text-lg font-semibold tabular-nums">{r.current}</p>
                      </div>
                      <Badge variant={adminSet ? 'default' : 'secondary'} className="shrink-0 text-xs">
                        {adminSet ? 'admin-set' : 'live'}
                      </Badge>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`rate-${r.code}`} className="text-xs">{r.label} override</Label>
                      <Input
                        id={`rate-${r.code}`}
                        type="number"
                        step={r.step}
                        min={r.min}
                        placeholder={r.placeholder}
                        value={r.value}
                        onChange={(e) => r.set(e.target.value)}
                      />
                      {adminSet && (
                        <button
                          type="button"
                          onClick={() => handleClear(r.code)}
                          disabled={update.isPending}
                          className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                        >
                          Clear, use live rate
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {!data?.NGN && (
              <p className="text-xs text-red-700">
                No naira rate: subscription prices cannot be published until you set one.
              </p>
            )}

            <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
              <li>
                Set the naira rate to the rate vendors actually buy at if it differs from the official one.
                It only affects prices you publish from now on.
              </li>
              <li>Add 2–3% above the live CAD/GBP rate to cover Stripe&apos;s currency conversion spread.</li>
            </ul>

            <Button onClick={handleSave} disabled={update.isPending}>
              {update.isPending ? 'Saving...' : 'Save rates'}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The numbers subscription pricing runs on. Bounds mirror
 * `subscriptionRulesSchema` in the API's admin routes.
 */
function SubscriptionRulesCard() {
  const { data, isLoading } = useSubscriptionRules();
  const update = useUpdateSubscriptionRules();
  const [form, setForm] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!data) return;
    setForm({
      marginTolerancePoints: String(data.marginTolerancePoints),
      minFillPercent: String(data.minFillPercent),
      pointsPerCurrencyUnit: String(data.pointsPerCurrencyUnit),
      annualDiscountPercent: String(data.annualDiscountPercent ?? 10),
      annualCancellationFeePercent: String(data.annualCancellationFeePercent ?? 10),
      USD: String(data.cardFeePercent.USD),
      CAD: String(data.cardFeePercent.CAD),
      GBP: String(data.cardFeePercent.GBP),
    });
  }, [data]);

  const n = (k: string) => Number(form[k]);
  const rulesPayload = {
    marginTolerancePoints: n('marginTolerancePoints'),
    minFillPercent: n('minFillPercent'),
    pointsPerCurrencyUnit: n('pointsPerCurrencyUnit'),
    annualDiscountPercent: n('annualDiscountPercent'),
    annualCancellationFeePercent: n('annualCancellationFeePercent'),
    cardFeePercent: { USD: n('USD'), CAD: n('CAD'), GBP: n('GBP') },
  };
  // The API's own bounds (subscriptionRulesSchema in @luvngift/shared), not a copy.
  const valid = Object.values(form).every((v) => v !== '') && subscriptionRulesSchema.safeParse(rulesPayload).success;

  const field = (key: string, label: string, hint: string) => (
    <div className="space-y-2">
      <Label htmlFor={key}>{label}</Label>
      <Input id={key} inputMode="decimal" value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Subscription pricing</CardTitle>
        <p className="text-sm text-muted-foreground">
          Card fees are used by every price. The vendor share and tolerance apply only to bundles and plans
          still priced the old way (a markup) until they are republished on the cost stack.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : (
          <>
            <SettingsGroup title="Margins and points">
              <div className="grid gap-4 sm:grid-cols-3">
                {field('marginTolerancePoints', 'Margin tolerance (points)', 'Flag a price whose live markup falls this far below its plan’s. 1–50.')}
                {field('minFillPercent', 'Minimum box fill (%)', 'How full a subscriber’s box must be. 50–100.')}
                {field('pointsPerCurrencyUnit', 'Points per US$1 / CA$1 / £1', 'How many points take 1 unit off a charge. 100 means 500 points = 5.00. 10–10,000.')}
              </div>
            </SettingsGroup>

            <div className="grid gap-6 xl:grid-cols-2">
              <SettingsGroup title="Paying for the year">
                <div className="grid gap-4 sm:grid-cols-2">
                  {field('annualDiscountPercent', 'Annual discount (%)', 'Off a year of deliveries paid at once, on curated and basket plans. Comes out of the platform share. Applies to prices published after a change. 0–30.')}
                  {field('annualCancellationFeePercent', 'Cancellation admin fee (%)', 'Taken from the refund when a paid year is cancelled part-way, on the undelivered value. 0–25.')}
                </div>
                <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                  The Refund Policy (section 6) states a 10% fee and the Terms state the discount is shown before
                  subscribing. Change the policy wording with the fee. The fee awaits the accountant&apos;s and a
                  lawyer&apos;s view: set it to 0 to stop charging it at once.
                </p>
              </SettingsGroup>

              <SettingsGroup title="Estimated card fees (%)">
                <div className="grid grid-cols-3 gap-4">
                  {field('CAD', 'CAD charges', 'Canadian cards.')}
                  {field('USD', 'USD charges', 'Includes conversion to CAD.')}
                  {field('GBP', 'GBP charges', 'Includes conversion to CAD.')}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Luvngift pays these from its share. They are estimates used to show what Luvngift
                  keeps; check them against your Stripe fees. They never change what anyone is charged.
                </p>
              </SettingsGroup>
            </div>

            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Defaults: tolerance{' '}
                {data?.defaults.marginTolerancePoints} points, minimum fill {data?.defaults.minFillPercent}%.
                Changing these does not reprice anything: republish a plan to apply them.
              </p>
              <Button
                className="shrink-0"
                disabled={update.isPending || !valid}
                onClick={() => update.mutate(rulesPayload)}
              >
                {update.isPending ? 'Saving...' : 'Save pricing settings'}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="mb-3 text-sm font-medium">{title}</p>
      {children}
    </div>
  );
}

/**
 * Controls the date range subscribers are promised for each recurring delivery.
 * Applies to cycles created from now on — deliveries already scheduled keep the
 * window they were given.
 */
function DeliveryWindowCard() {
  const { data, isLoading } = useDeliveryWindow();
  const update = useUpdateDeliveryWindow();

  // Not named `window` — that would shadow the global inside this component.
  const [lead, setLead] = useState('');
  const [windowLength, setWindowLength] = useState('');

  useEffect(() => {
    if (!data) return;
    setLead(String(data.leadDays));
    setWindowLength(String(data.windowDays));
  }, [data]);

  const leadNum = Number(lead);
  const windowNum = Number(windowLength);
  const valid =
    Number.isInteger(leadNum) && leadNum >= 0 && Number.isInteger(windowNum) && windowNum >= 1;

  // Mirrors the copy a subscriber sees in their cycle email.
  const preview = (() => {
    if (!valid) return null;
    const from = new Date();
    from.setDate(from.getDate() + leadNum);
    const to = new Date(from);
    to.setDate(to.getDate() + windowNum);
    const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
    return `${from.toLocaleDateString('en-GB', { day: 'numeric' })}–${to.toLocaleDateString('en-GB', opts)}`;
  })();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Subscription delivery window</CardTitle>
        <p className="text-sm text-muted-foreground">
          How long after a cycle is paid the delivery is promised. Subscribers see a range rather
          than a single date, so logistics delays don&apos;t read as a broken promise.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="dw-lead">Lead time (days)</Label>
                <Input
                  id="dw-lead"
                  type="number"
                  min="0"
                  value={lead}
                  onChange={(e) => setLead(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Days between payment and the earliest promised delivery.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="dw-length">Window length (days)</Label>
                <Input
                  id="dw-length"
                  type="number"
                  min="1"
                  value={windowLength}
                  onChange={(e) => setWindowLength(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  How wide the promised range is. Minimum 1.
                </p>
              </div>
            </div>

            {preview && (
              <div className="rounded-md border p-3 bg-muted/40 text-sm">
                <p className="font-medium">A subscriber paying today would be told:</p>
                <p className="text-muted-foreground mt-1">
                  &ldquo;Expected to arrive <strong>{preview}</strong>.&rdquo;
                </p>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Defaults are {data?.defaults.leadDays} and {data?.defaults.windowDays} days. Changes
              apply to future cycles only — deliveries already scheduled keep their original
              window.
            </p>

            <Button
              onClick={() => update.mutate({ leadDays: leadNum, windowDays: windowNum })}
              disabled={update.isPending || !valid}
            >
              {update.isPending ? 'Saving...' : 'Save delivery window'}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
