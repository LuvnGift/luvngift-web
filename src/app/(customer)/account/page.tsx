'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMe } from '@/hooks/use-auth';
import { useAuthStore } from '@/store/auth.store';
import { useSetLocation } from '@/hooks/use-user';
import {
  updateProfileSchema, UpdateProfileInput,
  updateLocationSchema, UpdateLocationInput,
} from '@luvngift/shared';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SavedCardsCard } from './saved-cards-card';
import Link from 'next/link';
import { DeleteAccountCard } from './delete-account-card';
import { ChangePasswordCard } from '@/components/account/change-password-card';
import { TwoFactorCard } from '@/components/account/two-factor-card';
import { MarketingPreferenceCard } from '@/components/marketing/marketing-preference-card';
import { latestAdultDateOfBirth } from '@luvngift/shared';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Spinner } from '@/components/ui/spinner';
import { MapPin, Repeat, ChevronRight, UserRound } from 'lucide-react';
import { toast } from 'sonner';

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const PROVINCES = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'],
  ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'], ['NS', 'Nova Scotia'],
  ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'],
  ['PE', 'Prince Edward Island'], ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon'],
];

export default function AccountPage() {
  const { data: user, isLoading } = useMe();
  const { setUser } = useAuthStore();
  const { mutate: setLocation, isPending: locationPending } = useSetLocation();
  const profileForm = useForm<UpdateProfileInput>({ resolver: zodResolver(updateProfileSchema) });
  const locationForm = useForm<UpdateLocationInput>({ resolver: zodResolver(updateLocationSchema) });
  const selectedCountry = locationForm.watch('buyerCountry');

  useEffect(() => {
    if (user) {
      profileForm.reset({
        firstName: user.firstName ?? '',
        lastName: user.lastName ?? '',
        dateOfBirth: user.dateOfBirth ? new Date(user.dateOfBirth).toISOString().split('T')[0] : '',
        username: user.username,
        phone: user.phone ?? '',
      });
      if (user.buyerCountry) {
        locationForm.reset({
          buyerCountry: user.buyerCountry as 'CA' | 'US' | 'GB',
          buyerProvince: user.buyerProvince ?? undefined,
          billingStreet: (user as any).billingStreet ?? undefined,
          billingCity: (user as any).billingCity ?? undefined,
          billingPostalCode: (user as any).billingPostalCode ?? undefined,
        });
      }
    }
  }, [user]);

  const onProfileSubmit = async (data: UpdateProfileInput) => {
    try {
      const res = await api.patch('/api/v1/users/me', data);
      if (user) {
        setUser({ ...user, ...res.data.data });
      }
      toast.success('Profile updated.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update profile.');
    }
  };

  if (isLoading) {
    return <div className="flex justify-center py-32"><Spinner size="lg" /></div>;
  }

  const initials = (user?.firstName?.charAt(0) ?? user?.username?.charAt(0) ?? '?').toUpperCase();
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username;
  const pErr = profileForm.formState.errors;
  const lErr = locationForm.formState.errors;
  const hasRegion = selectedCountry === 'CA' || selectedCountry === 'US';

  return (
    <div className="container mx-auto max-w-6xl px-4 py-10">
      {/* Who is signed in, and the one place most people come here for. */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar className="h-14 w-14">
            <AvatarFallback className="text-lg">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">{fullName}</h1>
            <p className="truncate text-sm text-muted-foreground">@{user?.username} · {user?.email}</p>
          </div>
        </div>
        <Link
          href="/account/subscriptions"
          className="group flex items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-muted/40"
        >
          <Repeat className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-sm">
            <span className="block font-medium">My subscriptions</span>
            <span className="block text-xs text-muted-foreground">Box, deliveries, skip, pause or cancel</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="space-y-10">
        <Section title="Personal details">
          {/* Profile */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle className="text-base">Profile</CardTitle>
              </div>
              <CardDescription>Your name and contact details.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
                <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
                  <Field id="firstName" label="First name" error={pErr.firstName?.message}>
                    <Input id="firstName" {...profileForm.register('firstName')} placeholder="Jane" autoComplete="given-name" />
                  </Field>
                  <Field id="lastName" label="Last name" error={pErr.lastName?.message}>
                    <Input id="lastName" {...profileForm.register('lastName')} placeholder="Doe" autoComplete="family-name" />
                  </Field>
                  <Field id="username" label="Username" error={pErr.username?.message}>
                    <Input id="username" {...profileForm.register('username')} />
                  </Field>
                  <Field id="email" label="Email" hint="Email cannot be changed.">
                    <Input id="email" value={user?.email ?? ''} disabled />
                  </Field>
                  <Field id="phone" label={<>Phone <span className="text-muted-foreground">(optional)</span></>}>
                    <Input id="phone" {...profileForm.register('phone')} type="tel" placeholder="+1 (555) 000-0000" />
                  </Field>
                  <Field id="dateOfBirth" label="Date of birth" hint="Used only to confirm you are 18 or older.">
                    <Input id="dateOfBirth" {...profileForm.register('dateOfBirth')} type="date" max={latestAdultDateOfBirth()} />
                  </Field>
                </div>
                <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                  {profileForm.formState.isSubmitting ? 'Saving...' : 'Save changes'}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Billing address */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle className="text-base">Billing address</CardTitle>
              </div>
              <CardDescription>
                Your home address, not the delivery address in Nigeria. Your country sets the currency you
                pay in.
                {!(user as any)?.billingStreet && (
                  <span className="block mt-1 text-destructive font-medium">
                    Billing address required before you can place orders.
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={locationForm.handleSubmit((d) => setLocation(d))} className="space-y-4">
                <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
                  <div className={hasRegion ? undefined : 'sm:col-span-2'}>
                    <Field id="buyerCountry" label="Country" error={lErr.buyerCountry?.message}>
                      <select id="buyerCountry" {...locationForm.register('buyerCountry')} className={SELECT_CLASS}>
                        <option value="">Select country…</option>
                        <option value="CA">Canada</option>
                        <option value="US">United States</option>
                        <option value="GB">United Kingdom</option>
                      </select>
                    </Field>
                  </div>

                  {selectedCountry === 'CA' && (
                    <Field id="buyerProvince" label="Province / Territory" error={lErr.buyerProvince?.message}>
                      <select id="buyerProvince" {...locationForm.register('buyerProvince')} className={SELECT_CLASS}>
                        <option value="">Select province…</option>
                        {PROVINCES.map(([code, name]) => (
                          <option key={code} value={code}>{name}</option>
                        ))}
                      </select>
                    </Field>
                  )}

                  {selectedCountry === 'US' && (
                    <Field id="buyerProvince" label={<>State <span className="text-muted-foreground">(optional)</span></>}>
                      <Input id="buyerProvince" {...locationForm.register('buyerProvince')} placeholder="NY" maxLength={2} />
                    </Field>
                  )}

                  <div className="sm:col-span-2">
                    <Field id="billingStreet" label="Street address" error={lErr.billingStreet?.message}>
                      <Input id="billingStreet" {...locationForm.register('billingStreet')} placeholder="123 Main St" />
                    </Field>
                  </div>

                  <Field id="billingCity" label="City" error={lErr.billingCity?.message}>
                    <Input id="billingCity" {...locationForm.register('billingCity')} placeholder="Toronto" />
                  </Field>

                  <Field
                    id="billingPostalCode"
                    label={<>Postal / ZIP code <span className="text-muted-foreground">(optional)</span></>}
                  >
                    <Input
                      id="billingPostalCode"
                      {...locationForm.register('billingPostalCode')}
                      placeholder={selectedCountry === 'US' ? '10001' : selectedCountry === 'GB' ? 'SW1A 1AA' : 'A1B 2C3'}
                    />
                  </Field>
                </div>

                <Button type="submit" disabled={locationPending}>
                  {locationPending ? 'Saving…' : 'Save address'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </Section>

        <Section title="Payments and email">
          <SavedCardsCard />
          <MarketingPreferenceCard />
        </Section>

        <Section title="Security">
          <ChangePasswordCard />
          <TwoFactorCard enabled={Boolean(user?.twoFactorEnabled)} />
        </Section>

        <section aria-labelledby="danger-heading" className="space-y-4">
          <h2 id="danger-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Delete account
          </h2>
          <DeleteAccountCard
            hasPassword={(user as { hasPassword?: boolean } | undefined)?.hasPassword !== false}
            twoFactorEnabled={Boolean(user?.twoFactorEnabled)}
          />
        </section>
      </div>
    </div>
  );
}

/** A titled row of cards: two side by side from lg up, stacked below. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      <div className="grid items-start gap-6 lg:grid-cols-2">{children}</div>
    </section>
  );
}

/** Label, control, then the error if there is one, otherwise the hint. */
function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: React.ReactNode;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-destructive text-xs">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
