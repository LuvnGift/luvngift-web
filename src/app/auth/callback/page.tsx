'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth.store';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { takeGoogleOptIn } from '@/lib/google-signup-consent';
import { postSignInPath, takeGoogleReturn } from '@/lib/auth-return';
import { signupTrafficSource, withSource } from '@/lib/traffic-attribution';
import { track } from '@/lib/analytics';

export default function AuthCallbackPage() {
  const router = useRouter();
  const { setUser } = useAuthStore();

  useEffect(() => {
    const run = async () => {
      // The API delivers the one-time code in the URL fragment so it never
      // reaches a server log or Referer header.
      const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
      const code = new URLSearchParams(hash).get('code');

      // Strip the code from the address bar / history immediately.
      window.history.replaceState(null, '', window.location.pathname);

      // Read (and clear) before anything can fail, so a stale one never lingers.
      const returnTo = takeGoogleReturn();

      if (!code) {
        router.replace('/login?error=oauth_failed');
        return;
      }

      try {
        // Exchange through the Next.js proxy → cookies are set first-party.
        // The sign-up page's marketing box, if it was ticked before Google.
        const marketingOptIn = takeGoogleOptIn();
        const r = await api.post('/api/v1/auth/oauth/exchange', {
          code,
          ...(marketingOptIn ? { marketingOptIn: true } : {}),
          // Recorded by the API only when this is the account's first sign-in.
          ...withSource(signupTrafficSource()),
        });
        const user = r.data.data.user;
        setUser(user);
        if (user.role === 'CUSTOMER') track('login', { method: 'google' });

        // Fresh page load (OAuth redirect) so the Router Cache is already empty.
        // Back to where they were: the page that sent them to sign in, else a
        // checkout saved in this browser, else home / the dashboard.
        router.replace(postSignInPath(returnTo, user.role));
      } catch {
        router.replace('/login?error=oauth_failed');
      }
    };

    run();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-screen items-center justify-center">
      <div className="text-center space-y-3">
        <Spinner />
        <p className="text-muted-foreground text-sm">Completing sign in...</p>
      </div>
    </div>
  );
}
