'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, ForgotPasswordInput } from '@luvngift/shared';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, MailCheck } from 'lucide-react';
import {
  AUTH_INPUT,
  AUTH_NARROW,
  AUTH_PRIMARY_BUTTON,
  AUTH_SECONDARY_BUTTON,
  AuthCard,
  AuthField,
  AuthIcon,
} from '@/components/auth/auth-shell';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordInput) => {
    setIsPending(true);
    try {
      await api.post('/api/v1/auth/forgot-password', data);
      setSent(true);
    } catch {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <AuthCard
      title="Reset password"
      subtitle={sent ? 'Check your inbox for a reset link.' : "Enter your email and we'll send a password reset link."}
      {...AUTH_NARROW}
      panel="password"
    >
      <div className="space-y-6">
        {!sent ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <AuthField id="email" label="Email" error={errors.email?.message}>
              <Input id="email" {...register('email')} type="email" placeholder="you@example.com" autoComplete="email" className={AUTH_INPUT} />
            </AuthField>
            <button type="submit" disabled={isPending} className={AUTH_PRIMARY_BUTTON}>
              {isPending ? 'Sending...' : 'Send reset link'}
            </button>
          </form>
        ) : (
          <div className="space-y-5 text-center">
            <AuthIcon tone="success"><MailCheck className="h-7 w-7" /></AuthIcon>
            <p className="text-sm text-muted-foreground">
              If an account exists with that email, you&apos;ll receive a reset link shortly.
            </p>
            <button type="button" className={AUTH_SECONDARY_BUTTON} onClick={() => setSent(false)}>
              Try a different email
            </button>
          </div>
        )}
        <Link
          href="/login"
          className="flex items-center justify-center gap-1 text-sm font-medium text-primary hover:underline underline-offset-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      </div>
    </AuthCard>
  );
}
