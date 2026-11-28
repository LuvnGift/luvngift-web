'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { updateLocationSchema, UpdateLocationInput } from '@luvngift/shared';
import { useSetLocation } from '@/hooks/use-user';
import { Input } from '@/components/ui/input';
import { MapPin } from 'lucide-react';
import { AUTH_INPUT, AUTH_PRIMARY_BUTTON, AuthCard, AuthField } from '@/components/auth/auth-shell';

const SELECT =
  'flex h-11 w-full rounded-lg border border-input bg-background px-3 text-sm sm:text-[13px] ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const COUNTRIES = [
  { code: 'CA', name: 'Canada' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
] as const;

const CANADIAN_PROVINCES = [
  { code: 'AB', name: 'Alberta' },
  { code: 'BC', name: 'British Columbia' },
  { code: 'MB', name: 'Manitoba' },
  { code: 'NB', name: 'New Brunswick' },
  { code: 'NL', name: 'Newfoundland and Labrador' },
  { code: 'NS', name: 'Nova Scotia' },
  { code: 'NT', name: 'Northwest Territories' },
  { code: 'NU', name: 'Nunavut' },
  { code: 'ON', name: 'Ontario' },
  { code: 'PE', name: 'Prince Edward Island' },
  { code: 'QC', name: 'Quebec' },
  { code: 'SK', name: 'Saskatchewan' },
  { code: 'YT', name: 'Yukon' },
];

const US_STATES = [
  { code: 'AL', name: 'Alabama' }, { code: 'AK', name: 'Alaska' }, { code: 'AZ', name: 'Arizona' },
  { code: 'AR', name: 'Arkansas' }, { code: 'CA', name: 'California' }, { code: 'CO', name: 'Colorado' },
  { code: 'CT', name: 'Connecticut' }, { code: 'DE', name: 'Delaware' }, { code: 'FL', name: 'Florida' },
  { code: 'GA', name: 'Georgia' }, { code: 'HI', name: 'Hawaii' }, { code: 'ID', name: 'Idaho' },
  { code: 'IL', name: 'Illinois' }, { code: 'IN', name: 'Indiana' }, { code: 'IA', name: 'Iowa' },
  { code: 'KS', name: 'Kansas' }, { code: 'KY', name: 'Kentucky' }, { code: 'LA', name: 'Louisiana' },
  { code: 'ME', name: 'Maine' }, { code: 'MD', name: 'Maryland' }, { code: 'MA', name: 'Massachusetts' },
  { code: 'MI', name: 'Michigan' }, { code: 'MN', name: 'Minnesota' }, { code: 'MS', name: 'Mississippi' },
  { code: 'MO', name: 'Missouri' }, { code: 'MT', name: 'Montana' }, { code: 'NE', name: 'Nebraska' },
  { code: 'NV', name: 'Nevada' }, { code: 'NH', name: 'New Hampshire' }, { code: 'NJ', name: 'New Jersey' },
  { code: 'NM', name: 'New Mexico' }, { code: 'NY', name: 'New York' }, { code: 'NC', name: 'North Carolina' },
  { code: 'ND', name: 'North Dakota' }, { code: 'OH', name: 'Ohio' }, { code: 'OK', name: 'Oklahoma' },
  { code: 'OR', name: 'Oregon' }, { code: 'PA', name: 'Pennsylvania' }, { code: 'RI', name: 'Rhode Island' },
  { code: 'SC', name: 'South Carolina' }, { code: 'SD', name: 'South Dakota' }, { code: 'TN', name: 'Tennessee' },
  { code: 'TX', name: 'Texas' }, { code: 'UT', name: 'Utah' }, { code: 'VT', name: 'Vermont' },
  { code: 'VA', name: 'Virginia' }, { code: 'WA', name: 'Washington' }, { code: 'WV', name: 'West Virginia' },
  { code: 'WI', name: 'Wisconsin' }, { code: 'WY', name: 'Wyoming' },
];

const GB_REGIONS = [
  { code: 'ENG', name: 'England' },
  { code: 'SCT', name: 'Scotland' },
  { code: 'WLS', name: 'Wales' },
  { code: 'NIR', name: 'Northern Ireland' },
];

export default function SetupLocationPage() {
  const { mutate: setLocation, isPending } = useSetLocation({ redirectTo: '/' });
  const [selectedCountry, setSelectedCountry] = useState<string>('');

  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<UpdateLocationInput>({
    resolver: zodResolver(updateLocationSchema),
  });

  const country = watch('buyerCountry');

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value as 'CA' | 'US' | 'GB';
    setValue('buyerCountry', val);
    setValue('buyerProvince', undefined);
    setSelectedCountry(val);
  };

  const provinceOptions =
    country === 'CA' ? CANADIAN_PROVINCES :
    country === 'US' ? US_STATES :
    country === 'GB' ? GB_REGIONS : [];

  const provinceLabel =
    country === 'CA' ? 'Province / Territory' :
    country === 'GB' ? 'Region' : 'State';

  return (
    <AuthCard
      title="Your billing address"
      subtitle="Your home address, not the delivery destination in Nigeria."
      panel="location"
    >
      <form onSubmit={handleSubmit((data) => setLocation(data))} className="space-y-5">
        <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3 text-[13px] text-muted-foreground">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Your country sets the currency you pay in. No sales tax is added to any order, because your
            gift is delivered in Nigeria.
          </p>
        </div>

        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
          <div className={country && provinceOptions.length > 0 ? undefined : 'sm:col-span-2'}>
            <AuthField id="buyerCountry" label="Country" error={errors.buyerCountry?.message}>
              <select id="buyerCountry" {...register('buyerCountry')} onChange={handleCountryChange} className={SELECT}>
                <option value="">Select country…</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
            </AuthField>
          </div>

          {/* Province / State — shown once country is selected */}
          {country && provinceOptions.length > 0 && (
            <AuthField
              id="buyerProvince"
              label={
                <>
                  {provinceLabel}
                  {country !== 'CA' && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
                </>
              }
              error={errors.buyerProvince?.message}
            >
              <select id="buyerProvince" {...register('buyerProvince')} className={SELECT}>
                <option value="">Select {provinceLabel.toLowerCase()}…</option>
                {provinceOptions.map((p) => (
                  <option key={p.code} value={p.code}>{p.name}</option>
                ))}
              </select>
            </AuthField>
          )}

          <div className="sm:col-span-2">
            <AuthField id="billingStreet" label="Street address" error={errors.billingStreet?.message}>
              <Input id="billingStreet" {...register('billingStreet')} placeholder="123 Main St" autoComplete="street-address" className={AUTH_INPUT} />
            </AuthField>
          </div>

          <AuthField id="billingCity" label="City" error={errors.billingCity?.message}>
            <Input id="billingCity" {...register('billingCity')} placeholder="Toronto" autoComplete="address-level2" className={AUTH_INPUT} />
          </AuthField>

          <AuthField
            id="billingPostalCode"
            label={<>Postal / ZIP code <span className="font-normal text-muted-foreground">(optional)</span></>}
          >
            <Input
              id="billingPostalCode"
              {...register('billingPostalCode')}
              placeholder={country === 'US' ? '10001' : country === 'GB' ? 'SW1A 1AA' : 'A1B 2C3'}
              autoComplete="postal-code"
              className={AUTH_INPUT}
            />
          </AuthField>
        </div>

        <button type="submit" disabled={isPending || !country} className={AUTH_PRIMARY_BUTTON}>
          {isPending ? 'Saving…' : 'Continue'}
        </button>
      </form>
    </AuthCard>
  );
}
