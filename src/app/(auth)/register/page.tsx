'use client';

import { useState } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@luvngift/shared';
import { Eye, EyeOff } from 'lucide-react';
import { useRegister } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';
import { isAdultDateOfBirth, latestAdultDateOfBirth, MARKETING_CONSENT_TEXT, MARKETING_OPT_IN_HEADLINE } from '@luvngift/shared';
import { rememberGoogleOptIn } from '@/lib/google-signup-consent';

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

  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Create account</CardTitle>
        <CardDescription>Start sending gifts to Nigeria today</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">First Name</Label>
              <Input id="firstName" {...field('firstName')} placeholder="Jane" autoComplete="given-name" />
              {errors.firstName && <p className="text-destructive text-xs">{errors.firstName.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">Last Name</Label>
              <Input id="lastName" {...field('lastName')} placeholder="Doe" autoComplete="family-name" />
              {errors.lastName && <p className="text-destructive text-xs">{errors.lastName.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="username">Username</Label>
            <Input id="username" {...field('username')} placeholder="janedoe" autoComplete="username" />
            {errors.username && <p className="text-destructive text-xs">{errors.username.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" {...field('email')} type="email" placeholder="you@example.com" autoComplete="email" />
            {errors.email && <p className="text-destructive text-xs">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input id="password" {...field('password')} type={showPassword ? 'text' : 'password'} placeholder="Min. 8 characters" autoComplete="new-password" className="pr-10" />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p className="text-destructive text-xs">{errors.password.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword">Confirm Password</Label>
            <div className="relative">
              <Input id="confirmPassword" {...field('confirmPassword')} type={showConfirm ? 'text' : 'password'} placeholder="Re-enter your password" autoComplete="new-password" className="pr-10" />
              <button
                type="button"
                onClick={() => setShowConfirm((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword && <p className="text-destructive text-xs">{errors.confirmPassword.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input id="phone" {...field('phone', { setValueAs: (v) => v === '' ? undefined : v })} type="tel" placeholder="+1 (555) 000-0000" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dateOfBirth">Date of birth</Label>
            <Input id="dateOfBirth" {...field('dateOfBirth')} type="date" max={latestAdultDateOfBirth()} autoComplete="bday" />
            <p className="text-xs text-muted-foreground">You must be 18 or older. We use this only to confirm your age.</p>
            {errors.dateOfBirth && <p className="text-destructive text-xs">{errors.dateOfBirth.message}</p>}
          </div>

          {/*
            Opt-in only (CASL/PECR): never pre-ticked, and not a condition of
            signing up. Directly above BOTH buttons (Create account and Continue
            with Google), so everyone sees it at the moment they decide.
          */}
          <label htmlFor="marketingOptIn" className="flex items-start gap-2.5 rounded-md border bg-muted/40 p-3 text-sm cursor-pointer">
            <input
              id="marketingOptIn"
              type="checkbox"
              checked={marketingOptIn}
              onChange={(e) => setMarketingOptIn(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
            />
            <span className="space-y-0.5">
              <span className="block font-medium text-foreground">
                {MARKETING_OPT_IN_HEADLINE}
              </span>
              <span className="block text-muted-foreground">
                {MARKETING_CONSENT_TEXT}{' '}
                <span className="text-xs">(optional)</span>
              </span>
            </span>
          </label>

          {error && (
            <p className="text-destructive text-sm text-center">
              {(error as any)?.response?.data?.error?.message ?? 'Registration failed. Please try again.'}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <div className="relative">
          <Separator />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-2 text-xs text-muted-foreground">
            or
          </span>
        </div>

        {/* Google OAuth */}
        <a
          href={`${apiUrl}/api/v1/auth/google`}
          onClick={() => rememberGoogleOptIn(marketingOptIn)}
          className="flex w-full items-center justify-center gap-3 rounded-md border border-input bg-background py-2.5 text-sm font-medium hover:bg-accent transition-colors"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          Continue with Google
        </a>

        <p className="text-center text-xs text-muted-foreground">
          By creating an account, with email or Google, you confirm you are 18 or older and agree to our{' '}
          <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">Terms of Service</Link>
          {' '}and{' '}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy Policy</Link>.
        </p>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
