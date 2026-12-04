'use client';

import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MapPin } from 'lucide-react';
import {
  COUNTRIES,
  getUserCurrency,
  needsPostalCode,
  needsRegion,
  toCountryCode,
  updateLocationSchema,
  type UpdateLocationInput,
} from '@luvngift/shared';
import { useAuthStore } from '@/store/auth.store';
import { useSetLocation } from '@/hooks/use-user';
import { useGeoCountry } from '@/hooks/use-geo-country';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldError } from '@/components/ui/field-error';
import { Spinner } from '@/components/ui/spinner';

export const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** Required for Canada. */
const CANADIAN_PROVINCES: ReadonlyArray<[string, string]> = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'],
  ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'], ['NS', 'Nova Scotia'],
  ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'],
  ['PE', 'Prince Edward Island'], ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon'],
];

/** DC included. */
const US_STATES: ReadonlyArray<[string, string]> = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'],
  ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'],
  ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'],
  ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'],
  ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'],
  ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'],
  ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'],
  ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'],
  ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'],
  ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'],
  ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
  ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'],
  ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
];

/** What the state / province line is called where the buyer lives. */
function regionLabel(country: string): string {
  if (country === 'CA') return 'Province / Territory';
  if (country === 'US') return 'State';
  if (country === 'GB') return 'County';
  return 'State / province / region';
}

const CURRENCY_WORDS = { CAD: 'Canadian dollars', GBP: 'British pounds', USD: 'US dollars' } as const;

const POSTAL_PLACEHOLDER: Record<string, string> = { CA: 'A1B 2C3', US: '10001', GB: 'SW1A 1AA' };

interface Props {
  /** Label of the save button, e.g. "Continue" at checkout, "Save address" on the account page. */
  submitLabel: string;
  /** Called once the address is saved to the account. */
  onSaved?: () => void;
  /** No toast: at checkout, moving to the next step is the feedback. */
  silent?: boolean;
}

/**
 * The buyer's billing address, saved to their account. Used at checkout
 * (shown only when the account has none, see useNeedsBilling) and on the
 * account page. The country is any country; it decides the currency they pay
 * in. Before one is saved, it is pre-filled with the country their IP points to.
 */
export function BillingAddressForm({ submitLabel, onSaved, silent = false }: Props) {
  const { user } = useAuthStore();
  const { mutateAsync: saveLocation, isPending } = useSetLocation({ silent });
  const geo = useGeoCountry(!user?.buyerCountry);

  const form = useForm<UpdateLocationInput>({
    resolver: zodResolver(updateLocationSchema),
    defaultValues: {
      buyerCountry: toCountryCode(user?.buyerCountry) ?? '',
      buyerProvince: user?.buyerProvince ?? '',
      billingStreet: user?.billingStreet ?? '',
      billingStreet2: user?.billingStreet2 ?? '',
      billingCity: user?.billingCity ?? '',
      billingPostalCode: user?.billingPostalCode ?? '',
    },
  });
  const { register, handleSubmit, setValue, getValues, watch, formState: { errors, dirtyFields } } = form;
  const country = watch('buyerCountry');

  // The IP answer usually arrives after the form renders. Fill it in only if
  // the buyer has not picked a country themselves meanwhile.
  useEffect(() => {
    if (geo.country && !getValues('buyerCountry') && !dirtyFields.buyerCountry) {
      setValue('buyerCountry', geo.country);
    }
  }, [geo.country, getValues, setValue, dirtyFields.buyerCountry]);

  // A province belongs to its country: switching country starts it again, so
  // "ON" is never saved against Germany. The saved one survives the first render.
  const previousCountry = useRef(country);
  useEffect(() => {
    if (previousCountry.current && previousCountry.current !== country) setValue('buyerProvince', '');
    previousCountry.current = country;
  }, [country, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await saveLocation(values);
      onSaved?.();
    } catch {
      // surfaced by the hook
    }
  });

  const currency = country ? getUserCurrency(country) : null;

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3 text-[13px] text-muted-foreground">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Your own address, not the delivery address in Nigeria. Your country sets the currency you pay
          in: Canadian dollars in Canada, British pounds in the UK and US dollars everywhere else.
        </p>
      </div>

      <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="buyerCountry">Country</Label>
          <select id="buyerCountry" autoComplete="country" {...register('buyerCountry')} className={SELECT_CLASS}>
            <option value="">Select country…</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
          <FieldError message={errors.buyerCountry?.message} />
          {currency && (
            <p className="text-xs text-muted-foreground">You&apos;ll pay in {CURRENCY_WORDS[currency]}.</p>
          )}
        </div>


        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="billingStreet">Street address</Label>
          <Input id="billingStreet" autoComplete="street-address" {...register('billingStreet')} placeholder="123 Main St" />
          <FieldError message={errors.billingStreet?.message} />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="billingStreet2">
            Apartment, suite, unit <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input id="billingStreet2" autoComplete="address-line2" {...register('billingStreet2')} />
          <FieldError message={errors.billingStreet2?.message} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="billingCity">City</Label>
          <Input id="billingCity" autoComplete="address-level2" {...register('billingCity')} />
          <FieldError message={errors.billingCity?.message} />
        </div>

        {/* Required everywhere except the few countries with no states (shared needsRegion). */}
        {needsRegion(country) && (
          <div className="space-y-1.5">
            <Label htmlFor="buyerProvince">{regionLabel(country)}</Label>
            {country === 'CA' || country === 'US' ? (
              <select
                id="buyerProvince"
                autoComplete="address-level1"
                {...register('buyerProvince')}
                className={SELECT_CLASS}
              >
                <option value="">Select {regionLabel(country).toLowerCase()}…</option>
                {(country === 'CA' ? CANADIAN_PROVINCES : US_STATES).map(([code, name]) => (
                  <option key={code} value={code}>{name}</option>
                ))}
              </select>
            ) : (
              <Input id="buyerProvince" autoComplete="address-level1" {...register('buyerProvince')} />
            )}
            <FieldError message={errors.buyerProvince?.message} />
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="billingPostalCode">
            Postal / ZIP code
            {!needsPostalCode(country) && <span className="text-muted-foreground"> (optional)</span>}
          </Label>
          <Input
            id="billingPostalCode"
            autoComplete="postal-code"
            {...register('billingPostalCode')}
            placeholder={POSTAL_PLACEHOLDER[country] ?? ''}
          />
          <FieldError message={errors.billingPostalCode?.message} />
        </div>
      </div>

      <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
        {isPending ? <><Spinner size="sm" className="mr-2" />Saving…</> : submitLabel}
      </Button>
    </form>
  );
}
