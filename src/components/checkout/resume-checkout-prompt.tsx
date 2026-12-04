'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/auth.store';
import { isAuthPage } from '@/lib/auth-return';
import { clearPendingCheckout, readPendingCheckout } from '@/lib/pending-checkout';

/** Once per tab: a buyer who says "not now" is not asked on every page. */
const OFFERED_KEY = 'luvngift.resumeCheckoutOffered';
/** A moment after the page settles, so the page they came for loads first. */
const SHOW_AFTER_MS = 1500;
const TOAST_ID = 'resume-checkout';

/**
 * Offers to finish a checkout that was saved before sign-in, when the buyer
 * signed in some other way than the link that brings them back (verified the
 * email in another tab and typed the address, opened the site later, …).
 *
 * The usual path never shows it: sign-in sends them straight to the saved page,
 * which reopens the checkout itself (and marks it resumed). Customers only.
 */
export function ResumeCheckoutPrompt() {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const isCustomer = useAuthStore((s) => s.isAuthenticated && s.user?.role === 'CUSTOMER');

  useEffect(() => {
    if (!isCustomer || isAuthPage(pathname)) return;
    const timer = setTimeout(() => {
      // Read when it fires: the page may have just resumed it.
      const saved = readPendingCheckout();
      if (!saved || saved.resumed) return;
      if (pathname === saved.returnPath.split('?')[0]) return;
      try {
        if (sessionStorage.getItem(OFFERED_KEY) === '1') return;
        sessionStorage.setItem(OFFERED_KEY, '1');
      } catch {
        /* private mode: may be offered again, harmless */
      }

      toast(`Continue sending ${saved.label}?`, {
        id: TOAST_ID,
        description: 'We kept the details you entered before signing in.',
        duration: 15000,
        action: { label: 'Continue', onClick: () => router.push(saved.returnPath) },
        cancel: { label: 'Discard', onClick: () => clearPendingCheckout() },
      });
    }, SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isCustomer, pathname, router]);

  return null;
}
