'use client';

import { isInSection } from '@/lib/auth-redirect';
import { isStaging } from '@/lib/app-env';
import { isAnalyticsAllowed } from '@/lib/analytics-consent';

export { bundleItem, type AnalyticsItem } from '@/lib/analytics-items';

/**
 * Google Analytics 4. The ONLY place that talks to gtag.
 *
 * Rules that keep it safe:
 *  - Loaded only in production builds with NEXT_PUBLIC_GA_MEASUREMENT_ID set,
 *    and only while `isAnalyticsAllowed()` (lib/analytics-consent).
 *  - Page views are sent by us (`trackPageView`), not by GA's own history
 *    tracking, so a page's address is cleaned first: only UTM tags survive in
 *    the query string, and pages whose address is a credential (vendor and
 *    bank-details links, unsubscribe, password reset, email verification) or
 *    that belong to the team (/admin, /ops) are never sent at all.
 *    → In GA4, Data streams → Enhanced measurement → "Page changes based on
 *      browser history events" must be OFF, or SPA navigations count twice.
 *  - Team accounts (ADMIN, STAFF) are not tracked: their browsing would read
 *    as customer behaviour.
 *  - `user_id` is our internal user id, never an email.
 *  - `purchase` is NOT sent from here. The API reports it once payment is
 *    confirmed (Measurement Protocol), so it is counted exactly once.
 */

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || undefined;
export const gaEnabled = Boolean(GA_MEASUREMENT_ID) && !isStaging;

/** Paths never reported to Google: their address is a credential, or they are the team's. */
const PRIVATE_SECTIONS = [
  '/admin', '/ops', '/vendor', '/unsubscribe', '/reset-password', '/verify-email', '/auth', '/2fa', '/error',
];

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_SECTIONS.some((s) => isInSection(pathname, s));
}

/** The address as GA4 may see it: the path, plus UTM tags only. */
export function cleanPageLocation(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (isPrivatePath(url.pathname)) return null;
  const kept = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (k.startsWith('utm_')) kept.append(k, v);
  const query = kept.toString();
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`;
}

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

let teamAccount = false;
let initialised = false;

/** Called by the loader when the signed-in user is known. */
export function setAnalyticsUser(user: { id: string; role?: string | null } | null): void {
  teamAccount = Boolean(user?.role && user.role !== 'CUSTOMER');
  if (!initialised || !window.gtag || !GA_MEASUREMENT_ID) return;
  window.gtag('config', GA_MEASUREMENT_ID, {
    user_id: user && !teamAccount ? user.id : null,
    send_page_view: false,
  });
}

/** Queues gtag's setup; the script itself is loaded by the GoogleAnalytics component. */
export function initGtag(userId: string | null): void {
  if (initialised || !GA_MEASUREMENT_ID || typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  // gtag must push the `arguments` object itself, not an array.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  window.gtag('js', new Date());
  window.gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    ...(userId && !teamAccount ? { user_id: userId } : {}),
  });
  initialised = true;
}

function canSend(): boolean {
  return gaEnabled && initialised && !teamAccount && isAnalyticsAllowed() && typeof window.gtag === 'function';
}

export function trackPageView(href: string, title: string): void {
  if (!canSend()) return;
  const location = cleanPageLocation(href);
  if (!location) return;
  window.gtag!('event', 'page_view', { page_location: location, page_title: title });
}

// ── Events ────────────────────────────────────────────────────────────────────

export type AnalyticsEvent =
  | 'view_item_list'
  | 'view_item'
  | 'customise_bundle'
  | 'begin_checkout'
  | 'add_shipping_info'
  | 'billing_saved'
  | 'add_payment_info'
  | 'sign_up'
  | 'login'
  | 'generate_lead'
  | 'subscription_start';

export function track(event: AnalyticsEvent, params: Record<string, unknown> = {}): void {
  if (!canSend()) return;
  if (typeof window !== 'undefined' && isPrivatePath(window.location.pathname)) return;
  window.gtag!('event', event, params);
}

/**
 * Withdrawn consent: GA's own cookies are deleted (they are set on the site's
 * registrable domain, e.g. .luvngift.com, so both forms are cleared).
 */
export function deleteGaCookies(): void {
  if (typeof document === 'undefined') return;
  const names = document.cookie
    .split(';')
    .map((c) => c.trim().split('=')[0])
    .filter((n) => n === '_ga' || n.startsWith('_ga_') || n === '_gid');
  const host = window.location.hostname;
  const parts = host.split('.');
  const domains = [host, ...(parts.length > 2 ? [`.${parts.slice(-2).join('.')}`] : [`.${host}`])];
  for (const name of names) {
    document.cookie = `${name}=; Path=/; Max-Age=0`;
    for (const d of domains) document.cookie = `${name}=; Path=/; Max-Age=0; Domain=${d}`;
  }
}

/** Test seam. */
export function resetAnalyticsForTests(): void {
  teamAccount = false;
  initialised = false;
}
