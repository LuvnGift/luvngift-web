'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  getConsent, setConsent, OPEN_CONSENT_EVENT, type ConsentValue,
} from '@/lib/cookie-consent';
import { consentRequiredForRegion } from '@/lib/analytics-consent';

/**
 * Cookie consent banner. Shows once until the visitor makes a choice, and
 * again whenever the footer's "Cookie settings" link asks for it, so a choice
 * can be changed as easily as it was made. The choice is stored in the
 * `cookie_consent` cookie and honoured by `ConsentedAnalytics`.
 *
 * Two forms, by region (`lib/analytics-consent`):
 *  - ask: where a yes is required first (UK, EU, Quebec, unknown), nothing
 *    runs until "Accept all".
 *  - notice: where analytics may run by default, it says so and offers
 *    "Turn off".
 *
 * Each answer is counted (per day and country, no id) through
 * /api/analytics/consent, so Admin → Sources can show how many say yes.
 */
type Mode = 'ask' | 'notice';

function countAnswer(answer: ConsentValue, consentRequired: boolean) {
  void fetch('/api/analytics/consent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ answer, consentRequired }),
    keepalive: true,
  }).catch(() => undefined);
}

export function CookieConsentBanner() {
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    let cancelled = false;
    const show = () =>
      void consentRequiredForRegion().then((required) => {
        if (!cancelled) setMode(required ? 'ask' : 'notice');
      });
    // Only show if no decision has been recorded yet.
    if (!getConsent()) show();
    window.addEventListener(OPEN_CONSENT_EVENT, show);
    return () => {
      cancelled = true;
      window.removeEventListener(OPEN_CONSENT_EVENT, show);
    };
  }, []);

  if (!mode) return null;

  const choose = (value: ConsentValue) => {
    setConsent(value);
    countAnswer(value, mode === 'ask');
    setMode(null);
  };

  const policy = (
    <Link href="/cookie-policy" className="font-medium text-foreground underline underline-offset-2">
      Cookie Policy
    </Link>
  );

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-50 print:hidden border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <div className="container mx-auto flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        {mode === 'ask' ? (
          <p className="text-sm text-muted-foreground">
            We use essential cookies to run Luvngift. With your consent, we also use analytics
            cookies (including Google Analytics) to see how visitors find us and use the site, and to
            measure loading speed. See our {policy}.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            We use essential cookies to run Luvngift, and analytics cookies (including Google
            Analytics) to see how visitors find us and use the site. You can turn analytics off
            now or at any time from &ldquo;Cookie settings&rdquo;. See our {policy}.
          </p>
        )}
        <div className="flex shrink-0 gap-2">
          {mode === 'ask' ? (
            <>
              <Button variant="outline" size="sm" onClick={() => choose('essential')}>
                Reject non-essential
              </Button>
              <Button size="sm" onClick={() => choose('all')}>
                Accept all
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => choose('essential')}>
                Turn off analytics
              </Button>
              <Button size="sm" onClick={() => choose('all')}>
                OK
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
