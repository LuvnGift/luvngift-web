'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@luvngift/shared';
import { useRegister } from '@/hooks/use-auth';
import Link from 'next/link';
import { isAdultDateOfBirth, latestAdultDateOfBirth, MARKETING_CONSENT_TEXT, MARKETING_OPT_IN_HEADLINE } from '@luvngift/shared';
import { rememberGoogleOptIn } from '@/lib/google-signup-consent';
import { rememberGoogleReturn, withRedirect } from '@/lib/auth-return';
import { Spinner } from '@/components/ui/spinner';
import {
  AUTH_PRIMARY_BUTTON,
  AuthCard,
  FloatingInput,
  FloatingPassword,
  GoogleButton,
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

const TITLE = 'Create account';
const SUBTITLE = 'Start sending gifts to Nigeria today';

function RegisterInner() {
  // Where the buyer was going (e.g. a checkout they started): carried to the
  // login page they land on after signing up, and across Google.
  const redirect = useSearchParams().get('redirect');
  const { mutate: register, isPending, error } = useRegister(redirect);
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
    <AuthCard title={TITLE} subtitle={SUBTITLE} panel="register">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/*
          Paired fields: two columns from sm up, one column on phones. No
          username (the API generates one from the name) and no phone (both
          can be set later on the account page), so the whole form, including
          Continue with Google, fits on one screen.
        */}
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <FloatingInput id="firstName" label="First name" autoComplete="given-name" error={errors.firstName?.message} {...field('firstName')} />
          <FloatingInput id="lastName" label="Last name" autoComplete="family-name" error={errors.lastName?.message} {...field('lastName')} />

          <FloatingInput id="email" label="Email" type="email" autoComplete="email" error={errors.email?.message} {...field('email')} />
          <FloatingInput
            id="dateOfBirth"
            label="Date of birth"
            type="date"
            max={latestAdultDateOfBirth()}
            autoComplete="bday"
            hint="You must be 18 or older. We use your date of birth only to confirm your age."
            error={errors.dateOfBirth?.message}
            {...field('dateOfBirth')}
          />

          <FloatingPassword
            id="password"
            label="Password"
            autoComplete="new-password"
            hint="At least 8 characters, with upper and lower case letters and a number."
            error={errors.password?.message}
            {...field('password')}
          />
          <FloatingPassword
            id="confirmPassword"
            label="Confirm password"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...field('confirmPassword')}
          />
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

        {/* Both ways in, side by side (stacked on phones), both directly under the opt-in box. */}
        <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <button type="submit" disabled={isPending} className={AUTH_PRIMARY_BUTTON}>
            {isPending ? 'Creating account...' : 'Create account'}
          </button>
          <span className="text-center text-xs text-muted-foreground" aria-hidden="true">or</span>
          <GoogleButton
            onClick={() => {
              rememberGoogleOptIn(marketingOptIn);
              rememberGoogleReturn(redirect);
            }}
          />
        </div>

        <p className="text-center text-xs text-muted-foreground">
          By creating an account, with email or Google, you confirm you are 18 or older and agree to our{' '}
          <Link href="/terms" className="font-medium text-primary underline underline-offset-2">Terms of Service</Link>
          {' '}and{' '}
          <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">Privacy Policy</Link>.
        </p>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link href={withRedirect('/login', redirect)} className="font-semibold text-primary underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}

// useSearchParams needs a Suspense boundary on a prerendered page.
export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <AuthCard title={TITLE} subtitle={SUBTITLE} panel="register">
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        </AuthCard>
      }
    >
      <RegisterInner />
    </Suspense>
  );
}
