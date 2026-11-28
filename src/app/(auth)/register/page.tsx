'use client';

import { useState } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@luvngift/shared';
import { useRegister } from '@/hooks/use-auth';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { isAdultDateOfBirth, latestAdultDateOfBirth, MARKETING_CONSENT_TEXT, MARKETING_OPT_IN_HEADLINE } from '@luvngift/shared';
import { rememberGoogleOptIn } from '@/lib/google-signup-consent';
import {
  AUTH_INPUT,
  AUTH_PRIMARY_BUTTON,
  AuthCard,
  AuthDivider,
  AuthField as Field,
  GoogleButton,
  PasswordInput,
} from '@/components/auth/auth-shell';

// Extend the shared schema with a client-only confirmPassword field. It is
// validated here but stripped before the request — the API never needs it.
// Date of birth is optional in the shared schema but required here: it is how
// we confirm the account holder is 18+ (the API enforces the same rule).
const registerFormSchema = registerSchema
  .extend({
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    dateOfBirth: z
      .string({ required_error: 'Date of birth is required' })
      .min(1, 'Date of birth is required')
      .refine((v) => isAdultDateOfBirth(v), 'You must be 18 or older to use Luvngift'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerFormSchema>;

export default function RegisterPage() {
  const { mutate: register, isPending, error } = useRegister();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  // One box for both ways in: the form and "Continue with Google".
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const { register: field, handleSubmit, formState: { errors } } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
  });

  const onSubmit = ({ confirmPassword: _confirmPassword, marketingOptIn: _ignored, ...payload }: RegisterFormValues) => {
    // Unticked = no consent; the source is only meaningful with a tick.
    register(marketingOptIn ? { ...payload, marketingOptIn: true, marketingConsentSource: 'signup_web' } : payload);
  };

  return (
    <AuthCard title="Create account" subtitle="Start sending gifts to Nigeria today" panel="register">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Paired fields: two columns from sm up, one column on phones. */}
        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
          <Field id="firstName" label="First name" error={errors.firstName?.message}>
            <Input id="firstName" {...field('firstName')} placeholder="Your first name" autoComplete="given-name" className={AUTH_INPUT} />
          </Field>
          <Field id="lastName" label="Last name" error={errors.lastName?.message}>
            <Input id="lastName" {...field('lastName')} placeholder="Your last name" autoComplete="family-name" className={AUTH_INPUT} />
          </Field>

          <Field id="username" label="Username" error={errors.username?.message}>
            <Input id="username" {...field('username')} placeholder="Choose a username" autoComplete="username" className={AUTH_INPUT} />
          </Field>
          <Field id="email" label="Email" error={errors.email?.message}>
            <Input id="email" {...field('email')} type="email" placeholder="you@example.com" autoComplete="email" className={AUTH_INPUT} />
          </Field>

          <Field
            id="password"
            label="Password"
            hint="At least 8 characters, with upper and lower case letters and a number."
            error={errors.password?.message}
          >
            <PasswordInput
              id="password"
              shown={showPassword}
              onToggle={() => setShowPassword((s) => !s)}
              placeholder="••••••••"
              autoComplete="new-password"
              className={AUTH_INPUT}
              {...field('password')}
            />
          </Field>
          <Field id="confirmPassword" label="Confirm password" error={errors.confirmPassword?.message}>
            <PasswordInput
              id="confirmPassword"
              shown={showConfirm}
              onToggle={() => setShowConfirm((s) => !s)}
              placeholder="••••••••"
              autoComplete="new-password"
              className={AUTH_INPUT}
              {...field('confirmPassword')}
            />
          </Field>

          <Field
            id="phone"
            label={<>Phone <span className="font-normal text-muted-foreground">(optional)</span></>}
          >
            <Input
              id="phone"
              {...field('phone', { setValueAs: (v) => (v === '' ? undefined : v) })}
              type="tel"
              placeholder="Your phone number"
              autoComplete="tel"
              className={AUTH_INPUT}
            />
          </Field>
          <Field
            id="dateOfBirth"
            label="Date of birth"
            hint="You must be 18 or older. Used only to confirm your age."
            error={errors.dateOfBirth?.message}
          >
            <Input id="dateOfBirth" {...field('dateOfBirth')} type="date" max={latestAdultDateOfBirth()} autoComplete="bday" className={AUTH_INPUT} />
          </Field>
        </div>

        {/*
          Opt-in only (CASL/PECR): never pre-ticked, and not a condition of
          signing up. Directly above BOTH buttons (Create account and Continue
          with Google), so everyone sees it at the moment they decide. The
          wording is MARKETING_CONSENT_TEXT, versioned in shared: never
          shorten it here.
        */}
        <label htmlFor="marketingOptIn" className="flex cursor-pointer items-start gap-3 text-[13px]">
          <input
            id="marketingOptIn"
            type="checkbox"
            checked={marketingOptIn}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
          />
          <span>
            <span className="font-medium text-foreground">{MARKETING_OPT_IN_HEADLINE}</span>{' '}
            <span className="text-muted-foreground">{MARKETING_CONSENT_TEXT} Optional.</span>
          </span>
        </label>

        {error && (
          <p className="text-center text-sm text-destructive" role="alert">
            {(error as any)?.response?.data?.error?.message ?? 'Registration failed. Please try again.'}
          </p>
        )}

        <div className="space-y-4">
          <button type="submit" disabled={isPending} className={AUTH_PRIMARY_BUTTON}>
            {isPending ? 'Creating account...' : 'Create account'}
          </button>
          <AuthDivider />
          <GoogleButton onClick={() => rememberGoogleOptIn(marketingOptIn)} />
        </div>

        <p className="text-center text-xs text-muted-foreground">
          By creating an account, with email or Google, you confirm you are 18 or older and agree to our{' '}
          <Link href="/terms" className="font-medium text-primary underline underline-offset-2">Terms of Service</Link>
          {' '}and{' '}
          <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">Privacy Policy</Link>.
        </p>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-primary underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
