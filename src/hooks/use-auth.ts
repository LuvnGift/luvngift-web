'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { disconnectSocket } from '@/lib/socket';
import type { LoginInput, RegisterInput } from '@luvngift/shared';
import { postSignInPath, withRedirect } from '@/lib/auth-return';
import { clearPendingCheckout } from '@/lib/pending-checkout';
import { signupTrafficSource, withSource } from '@/lib/traffic-attribution';
import { track } from '@/lib/analytics';

export const useLogin = (opts?: { onError?: (err: any) => void }) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser, setPendingTwoFactorToken } = useAuthStore();

  return useMutation({
    mutationFn: (data: LoginInput) =>
      api.post('/api/v1/auth/login', data).then((r) => r.data.data),
    onSuccess: (data) => {
      if (data.requiresTwoFactor) {
        setPendingTwoFactorToken(data.tempToken);
        // Carry ?redirect= through the code step, so an alert-email link still
        // lands where it pointed for an account with 2FA.
        const next = searchParams.get('redirect');
        router.push(next ? `/2fa?redirect=${encodeURIComponent(next)}` : '/2fa');
        return;
      }
      setUser(data.user);
      if (data.user?.role === 'CUSTOMER') track('login', { method: 'email' });
      // ?redirect= if given (same-site only), else a checkout this browser saved
      // before sign-in, else home / the dashboard.
      const redirect = postSignInPath(searchParams.get('redirect'), data.user?.role);
      // Soft navigation keeps SPA state. Safe now that no protected-route link is
      // rendered (and prefetched) while logged out: /custom is public and
      // My Orders is hidden until authenticated, so the Router Cache can't be
      // poisoned with a redirect-to-login. refresh() clears any prior entry.
      router.refresh();
      router.push(redirect);
    },
    onError: opts?.onError,
  });
};

/** `redirect` is carried to the login page the new account is sent to. */
export const useRegister = (redirect?: string | null) => {
  const router = useRouter();
  return useMutation({
    mutationFn: (data: RegisterInput) =>
      api.post('/api/v1/auth/register', { ...data, ...withSource(signupTrafficSource()) }).then((r) => r.data.data),
    onSuccess: () => {
      track('sign_up', { method: 'email' });
      router.push(withRedirect('/login?registered=true', redirect));
    },
  });
};

export const useLogout = () => {
  const { clearAuth } = useAuthStore();
  const queryClient = useQueryClient();

  const cleanup = () => {
    clearAuth();
    // A checkout saved before sign-in holds recipient details: not for the next
    // person on this browser.
    clearPendingCheckout();
    disconnectSocket();
    queryClient.clear();
    // Hard navigation on logout: fully discards the Router Cache and in-memory
    // state so no authenticated page can be served from cache after signing out.
    window.location.href = '/';
  };

  return useMutation({
    mutationFn: () => api.post('/api/v1/auth/logout').then((r) => r.data),
    onSuccess: cleanup,
    onError: cleanup,
  });
};

export const useMe = () => {
  const { isAuthenticated, setUser } = useAuthStore();
  const query = useQuery({
    queryKey: ['me'],
    queryFn: () => api.get('/api/v1/users/me').then((r) => r.data.data),
    enabled: isAuthenticated,
    retry: false,
  });

  useEffect(() => {
    if (query.isSuccess && query.data) setUser(query.data);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.isSuccess, query.data]);

  // Intentionally no clearAuth() on error here. The axios interceptor is the single
  // authority on auth failures: it refreshes on 401 and, only if refresh truly fails,
  // clears auth and redirects to /login. Logging out on every query error (transient
  // network blips, 500s, refresh races) is what made the header flicker to signed-out.

  return query;
};
