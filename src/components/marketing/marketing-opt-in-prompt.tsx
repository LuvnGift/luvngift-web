'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Mail, X } from 'lucide-react';
import { MARKETING_CONSENT_TEXT } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/auth.store';
import { getConsent } from '@/lib/cookie-consent';
import { isInSection } from '@/lib/auth-redirect';
import {
  useDismissMarketingPrompt,
  useMarketingPreference,
  useSetMarketingPreference,
} from '@/hooks/use-marketing';

/**
 * Where the question never appears: the team's areas, sign-in and account
 * setup, anywhere someone is filling in a form or paying, the unsubscribe
 * page, and the legal pages (asking while someone reads the Privacy Policy
 * would look like pressure).
 */
const QUIET_SECTIONS = [
  '/admin', '/ops', '/vendor',
  '/login', '/register', '/2fa', '/forgot-password', '/reset-password', '/verify-email', '/setup-location', '/auth',
  '/custom', '/subscriptions/new', '/unsubscribe',
  '/privacy', '/terms', '/cookie-policy', '/refund-policy', '/substitution-policy', '/vendor-agreement', '/account-deletion',
];
const isQuiet = (pathname: string) =>
  QUIET_SECTIONS.some((s) => isInSection(pathname, s)) || /^\/orders\/[^/]+/.test(pathname);

/** A moment after the page settles, so it never competes with what they came for. */
const SHOW_AFTER_MS = 4000;

/** × hides it for this visit only; "No, thanks" is the answer that is recorded. */
const HIDDEN_KEY = 'luvngift.marketingPromptHidden';
const hiddenThisVisit = () => {
  try {
    return sessionStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * The one-time "would you like our weekly email?" question, shown on any
 * page to signed-in customers who have never answered it (everyone who
 * registered before the box existed, and Google sign-ups). Asked here and not
 * by email: CASL and the UK rules treat an email asking for consent as
 * marketing, and our Privacy Policy says we never send one. Both answers are
 * recorded, so it never returns.
 *
 * Waits for the cookie banner to be answered, so two questions never stack.
 * Customers only: team accounts are never marketed to.
 */
export function MarketingOptInPrompt() {
  const pathname = usePathname() ?? '/';
  const isCustomer = useAuthStore((s) => s.isAuthenticated && s.user?.role === 'CUSTOMER');
  const { data } = useMarketingPreference(isCustomer);
  const setPreference = useSetMarketingPreference();
  const dismiss = useDismissMarketingPrompt();
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);

  const wanted = isCustomer && Boolean(data?.promptPending) && !isQuiet(pathname) && !hidden;

  useEffect(() => {
    if (!wanted) return;
    if (hiddenThisVisit()) {
      setHidden(true);
      return;
    }
    // Re-checked on a timer because the cookie banner closes without a route change.
    const timer = setInterval(() => {
      if (getConsent()) {
        setReady(true);
        clearInterval(timer);
      }
    }, SHOW_AFTER_MS);
    return () => clearInterval(timer);
  }, [wanted]);

  if (!wanted || !ready) return null;
  const busy = setPreference.isPending || dismiss.isPending;
  const hideForNow = () => {
    try {
      sessionStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // Private mode: hidden until the next page load, which is fine.
    }
    setHidden(true);
  };

  return (
    <div
      role="dialog"
      aria-labelledby="marketing-prompt-title"
      aria-describedby="marketing-prompt-text"
      className="fixed inset-x-4 bottom-24 z-40 print:hidden sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[380px]"
    >
      <div className="rounded-xl border bg-background p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <Mail className="h-4 w-4 text-primary" aria-hidden />
          </div>
          <div className="flex-1 space-y-3">
            <div className="space-y-1">
              <p id="marketing-prompt-title" className="font-semibold leading-snug">
                Would you like our weekly gift email?
              </p>
              <p id="marketing-prompt-text" className="text-sm text-muted-foreground">
                {MARKETING_CONSENT_TEXT}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy}
                onClick={() => setPreference.mutate({ optIn: true, source: 'prompt_web' })}
              >
                Yes, sign me up
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => dismiss.mutate()}>
                No, thanks
              </Button>
            </div>
          </div>
          <button
            type="button"
            onClick={hideForNow}
            disabled={busy}
            aria-label="Not now"
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
