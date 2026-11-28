'use client';

import { Suspense, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { XCircle } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { passwordSchema } from '@luvngift/shared';
import {
  AUTH_INPUT,
  AUTH_NARROW,
  AUTH_PRIMARY_BUTTON,
  AUTH_SECONDARY_BUTTON,
  AuthCard,
  AuthField,
  AuthIcon,
  PasswordInput,
} from '@/components/auth/auth-shell';

const schema = z.object({
  // The API's rule (passwordSchema in @luvngift/shared): a weaker one let a
  // password through here that the API then refused.
  password: passwordSchema,
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type FormData = z.infer<typeof schema>;

const TITLE = 'Set new password';
const SUBTITLE = 'Choose a strong password for your account.';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    try {
      await api.post('/api/v1/auth/reset-password', { token, password: data.password });
      toast.success('Password updated. Please sign in.');
      router.push('/login');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Reset failed. The link may have expired.');
    }
  };

  if (!token) {
    return (
      <AuthCard title="Invalid reset link" subtitle="This link is missing its reset code." {...AUTH_NARROW} panel="password">
        <div className="space-y-5 text-center">
          <AuthIcon tone="error"><XCircle className="h-7 w-7" /></AuthIcon>
          <p className="text-sm text-muted-foreground">Ask for a new link and use the newest email we send.</p>
          <Link href="/forgot-password" className={AUTH_SECONDARY_BUTTON}>Send a new link</Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={TITLE} subtitle={SUBTITLE} {...AUTH_NARROW} panel="password">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <AuthField
          id="password"
          label="New password"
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
            {...register('password')}
          />
        </AuthField>
        <AuthField id="confirmPassword" label="Confirm password" error={errors.confirmPassword?.message}>
          <PasswordInput
            id="confirmPassword"
            shown={showConfirm}
            onToggle={() => setShowConfirm((s) => !s)}
            placeholder="Repeat password"
            autoComplete="new-password"
            className={AUTH_INPUT}
            {...register('confirmPassword')}
          />
        </AuthField>
        <button type="submit" disabled={isSubmitting} className={AUTH_PRIMARY_BUTTON}>
          {isSubmitting ? 'Updating...' : 'Update password'}
        </button>
      </form>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <AuthCard title={TITLE} subtitle={SUBTITLE} {...AUTH_NARROW} panel="password">
          <div className="flex justify-center py-12"><Spinner size="lg" /></div>
        </AuthCard>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}
