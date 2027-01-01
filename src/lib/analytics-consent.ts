'use client';

import type { GeoCountryResponse } from '@luvngift/shared';
import { CONSENT_EVENT, getConsent, type ConsentValue } from '@/lib/cookie-consent';

/**
 * Whether analytics (Google Analytics, Vercel Analytics, the stored source of a
 * visit) may run for this visitor. ONE answer, read by every analytics surface.
 *
 *  - The visitor's own answer always wins: "all" = on, "essential" = off.
 *  - With no answer yet, it depends on where they are (`/api/geo` →
 *    `consentRequired`, from `analyticsConsentRequired` in shared): where a yes
 *    is required (UK, EU, Quebec, unknown) analytics stay off until they say
 *    yes; elsewhere they run, with a notice and a "turn analytics off" link.
 *
 * Which countries run by default is the server-only setting
 * ANALYTICS_DEFAULT_ON_COUNTRIES. Empty (the default) = every region needs a yes.
 */

/** Pure: the rule above. */
export function analyticsAllowed(consent: ConsentValue | null, consentRequired: boolean): boolean {
  if (consent === 'all') return true;
  if (consent === 'essential') return false;
  return !consentRequired;
}

const GEO_TIMEOUT_MS = 2500;
let regionPromise: Promise<boolean> | null = null;

/**
 * Whether this visitor's region needs a yes first. Asked once per page load,
 * and only by visitors who have not answered. Any failure = needs a yes.
 */
export function consentRequiredForRegion(): Promise<boolean> {
  if (!regionPromise) {
    regionPromise = fetch('/api/geo', { signal: AbortSignal.timeout(GEO_TIMEOUT_MS) })
      .then(async (res) => {
        if (!res.ok) return true;
        const body = (await res.json()) as { data?: GeoCountryResponse };
        return body.data?.consentRequired ?? true;
      })
      .catch(() => true);
  }
  return regionPromise;
}

type Listener = (allowed: boolean) => void;
let allowed = false;
let started = false;
const listeners = new Set<Listener>();

function set(next: boolean) {
  if (next === allowed) return;
  allowed = next;
  for (const l of listeners) l(next);
}

/** Starts listening (idempotent). Called by the root layout's analytics loader. */
export function startAnalyticsConsent(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const consent = getConsent();
  if (consent) set(analyticsAllowed(consent, true));
  else void consentRequiredForRegion().then((required) => set(analyticsAllowed(getConsent(), required)));
  window.addEventListener(CONSENT_EVENT, (e) => {
    set(analyticsAllowed((e as CustomEvent<ConsentValue>).detail, true));
  });
}

export function isAnalyticsAllowed(): boolean {
  return allowed;
}

/** Calls `listener` on every change; returns the unsubscribe. */
export function onAnalyticsAllowedChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test seam: forget the state between tests. */
export function resetAnalyticsConsentForTests(): void {
  allowed = false;
  started = false;
  regionPromise = null;
  listeners.clear();
}
