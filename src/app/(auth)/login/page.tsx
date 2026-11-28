'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, LoginInput } from '@luvngift/shared';
import { useLogin } from '@/hooks/use-auth';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { toast } from 'sonner';
import Link from 'next/link';
import {
  AUTH_INPUT,
  AUTH_NARROW,
  AUTH_PRIMARY_BUTTON,
  AuthCard,
  AuthDivider,
  AuthField,
  GoogleButton,
  PasswordInput,
} from '@/components/auth/auth-shell';

const TITLE = 'Welcome back';
const SUBTITLE = 'Sign in to your account';



function LoginInner() {
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const { mutate: login, isPending, error } = useLogin({
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message ?? 'Login failed. Check your credentials and try again.');
    },
  });
  const { register, handleSubmit, formState: { errors } } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (searchParams.get('registered') === 'true') {
      toast.success('Account created! Check your email to verify your address.');
    }
    if (searchParams.get('error') === 'oauth_failed') {
      toast.error('Google sign-in failed. Please try again.');
    }
  }, [searchParams]);

  return (
    <AuthCard title={TITLE} subtitle={SUBTITLE} {...AUTH_NARROW} panel="login">
      <div className="space-y-5">
        <form onSubmit={handleSubmit((data) => login(data))} method="post" className="space-y-5">
          <AuthField id="email" label="Email" error={errors.email?.message}>
            <Input id="email" {...register('email')} type="email" placeholder="you@example.com" autoComplete="email" className={AUTH_INPUT} />
          </AuthField>

          <AuthField
            id="password"
            label="Password"
            error={errors.password?.message}
            action={
              <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline underline-offset-2">
                Forgot password?
              </Link>
            }
          >
            <PasswordInput
              id="password"
              shown={showPassword}
              onToggle={() => setShowPassword((s) => !s)}
              placeholder="Your password"
              autoComplete="current-password"
              className={AUTH_INPUT}
              {...register('password')}
            />
          </AuthField>

          {error && (
            <p className="text-center text-sm text-destructive" role="alert">
              {(error as any)?.response?.data?.error?.message ?? 'Invalid credentials.'}
            </p>
          )}

          <button type="submit" disabled={isPending} className={AUTH_PRIMARY_BUTTON}>
            {isPending ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <AuthDivider />

        <GoogleButton />
        {/* Google sign-in creates an account on first use, so it needs the same
            acceptance text as the register form. */}
        <p className="text-center text-xs text-muted-foreground">
          New to Luvngift? Continuing with Google creates an account. You confirm you are 18 or
          older and agree to our{' '}
          <Link href="/terms" className="font-medium text-primary underline underline-offset-2">Terms of Service</Link>
          {' '}and{' '}
          <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">Privacy Policy</Link>.
        </p>

        <p className="text-center text-sm text-muted-foreground">
          No account?{' '}
          <Link href="/register" className="font-semibold text-primary underline underline-offset-4">
            Create one
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <AuthCard title={TITLE} subtitle={SUBTITLE} {...AUTH_NARROW} panel="login">
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        </AuthCard>
      }
    >
      <LoginInner />
    </Suspense>
  );
}
