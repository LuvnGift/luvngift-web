'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { withRedirect } from '@/lib/auth-return';
import { readPendingCheckout, type PendingCheckout } from '@/lib/pending-checkout';
import Link from 'next/link';
import {
  AUTH_NARROW,
  AUTH_PRIMARY_BUTTON,
  AUTH_SECONDARY_BUTTON,
  AuthCard,
  AuthIcon,
} from '@/components/auth/auth-shell';

type Status = 'loading' | 'success' | 'error';

const SUBTITLE: Record<Status, string> = {
  loading: 'Verifying your email address...',
  success: 'Your account is active.',
  error: 'We could not verify this link.',
};

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>('loading');
  // A checkout this browser saved before sign-up. Usually this page opens in a
  // new tab from the email, so ?redirect= cannot reach it; localStorage can.
  // Read after mount: the server render has no storage.
  const [pending, setPending] = useState<PendingCheckout | null>(null);
  useEffect(() => setPending(readPendingCheckout()), []);

  useEffect(() => {
    const token = searchParams.get('token');
    if (!token) {
      setStatus('error');
      return;
    }

    api.post('/api/v1/auth/verify-email', { token })
      .then(() => setStatus('success'))
      .catch(() => setStatus('error'));
  }, [searchParams]);

  return (
    <AuthCard title="Email verification" subtitle={SUBTITLE[status]} {...AUTH_NARROW} panel="secure">
      <div className="space-y-6 text-center" aria-live="polite">
        {status === 'loading' && (
          <AuthIcon><Loader2 className="h-7 w-7 animate-spin" /></AuthIcon>
        )}
        {status === 'success' && (
          <>
            <AuthIcon tone="success"><CheckCircle className="h-7 w-7" /></AuthIcon>
            <div className="space-y-1">
              <p className="font-semibold">Email verified!</p>
              <p className="text-sm text-muted-foreground">
                {pending
                  ? `Sign in to finish sending ${pending.label}. Your details are saved.`
                  : 'Sign in to start sending gifts.'}
              </p>
            </div>
            <Link href={withRedirect('/login', pending?.returnPath)} className={AUTH_PRIMARY_BUTTON}>
              {pending ? 'Sign in and continue' : 'Sign in'}
            </Link>
          </>
        )}
        {status === 'error' && (
          <>
            <AuthIcon tone="error"><XCircle className="h-7 w-7" /></AuthIcon>
            <div className="space-y-1">
              <p className="font-semibold">Verification failed</p>
              <p className="text-sm text-muted-foreground">
                The link is invalid or has expired. Request a new one by registering again.
              </p>
            </div>
            <Link href="/register" className={AUTH_SECONDARY_BUTTON}>Back to register</Link>
          </>
        )}
      </div>
    </AuthCard>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthCard title="Email verification" subtitle={SUBTITLE.loading} {...AUTH_NARROW} panel="secure">
          <AuthIcon><Loader2 className="h-7 w-7 animate-spin" /></AuthIcon>
        </AuthCard>
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
