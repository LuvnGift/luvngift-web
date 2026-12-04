'use client';

import { hasBillingAddress } from '@luvngift/shared';
import { useAuthStore } from '@/store/auth.store';

/**
 * Whether checkout must ask for the billing address before going on: true for
 * a signed-in buyer whose account has none. The API refuses an order without
 * one (same shared rule), so asking first keeps the buyer in the flow instead
 * of sending them to their profile.
 *
 * `ready` is false while a signed-in buyer's account is still loading, so a
 * checkout can wait rather than show the wrong first step.
 */
export function useNeedsBilling(): { ready: boolean; needsBilling: boolean } {
  const { user, isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return { ready: true, needsBilling: false };
  if (!user) return { ready: false, needsBilling: false };
  return { ready: true, needsBilling: !hasBillingAddress(user) };
}
