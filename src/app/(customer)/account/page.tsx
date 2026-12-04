'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMe } from '@/hooks/use-auth';
import { useAuthStore } from '@/store/auth.store';
import { updateProfileSchema, UpdateProfileInput, hasBillingAddress } from '@luvngift/shared';
import { BillingAddressForm } from '@/components/checkout/billing-address-form';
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

export default function AccountPage() {
  const { data: user, isLoading } = useMe();
  // The billing form reads the same store, so it renders once the store has the user.
  const { user: storeUser, setUser } = useAuthStore();
  const profileForm = useForm<UpdateProfileInput>({ resolver: zodResolver(updateProfileSchema) });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        firstName: user.firstName ?? '',
        lastName: user.lastName ?? '',
        dateOfBirth: user.dateOfBirth ? new Date(user.dateOfBirth).toISOString().split('T')[0] : '',
        username: user.username,
        phone: user.phone ?? '',
      });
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
                Your home address, not the delivery address in Nigeria.
                {user && !hasBillingAddress(user) && (
                  <span className="block mt-1">
                    {user.billingStreet ? 'Some details are missing.' : 'Not set yet.'} We will also ask
                    at your next checkout.
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Keyed on the user so the form starts from what is saved. */}
              {storeUser && <BillingAddressForm key={storeUser.id} submitLabel="Save address" />}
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
