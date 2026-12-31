'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import {
  isAnalyticsAllowed, onAnalyticsAllowedChange, startAnalyticsConsent,
} from '@/lib/analytics-consent';
import {
  analyticsIdentity, deleteGaCookies, GA_MEASUREMENT_ID, gaEnabled, initGtag, setAnalyticsPage, setAnalyticsUser,
  trackPageView,
} from '@/lib/analytics';
import { captureLanding, clearStoredAttribution, persistAttribution } from '@/lib/traffic-attribution';
import { useAuthStore } from '@/store/auth.store';

/**
 * Every analytics surface, loaded only while analytics are allowed for this
 * visitor (`lib/analytics-consent`: their answer, else their region's rule):
 * Vercel Analytics + Speed Insights, Google Analytics 4, and keeping the
 * visit's source across visits (`lib/traffic-attribution`).
 *
 * The landing of THIS visit is read on every page load whatever the answer,
 * and held in memory only, so a sign-up or order can say where it came from.
 *
 * Withdrawing consent deletes GA's cookies and the stored sources, then
 * reloads: the scripts are already injected and unmounting would not remove them.
 */
export function ConsentedAnalytics() {
  const [allowed, setAllowed] = useState(false);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const pathname = usePathname();
  // GA waits until we know who is signed in, and never loads for a team account.
  const identity = analyticsIdentity(isAuthenticated, user);
  const gaReady = allowed && gaEnabled && (identity === 'visitor' || identity === 'customer');
  const loaded = useRef(false);

  useEffect(() => {
    captureLanding();
    startAnalyticsConsent();
    const apply = (next: boolean) => {
      if (next) {
        loaded.current = true;
        persistAttribution();
        setAllowed(true);
      } else if (loaded.current) {
        deleteGaCookies();
        clearStoredAttribution();
        window.location.reload();
      } else {
        // Never allowed on this page, but a yes from an earlier visit may have stored some.
        clearStoredAttribution();
      }
    };
    if (isAnalyticsAllowed()) apply(true);
    return onAnalyticsAllowedChange(apply);
  }, []);

  // GA4 is set up the moment it is allowed, with whoever is signed in.
  // The page first: on a private one GA is off before anything can be sent.
  useEffect(() => {
    setAnalyticsPage(window.location.href);
  }, [pathname]);

  // Then who: a team account signing in on a page where GA is already loaded
  // switches it off entirely (setAnalyticsUser), so nothing more is sent.
  useEffect(() => {
    if (!allowed || !gaEnabled || identity === 'pending') return;
    setAnalyticsUser(user ? { id: user.id, role: user.role } : null);
  }, [allowed, identity, user]);

  // Set up once; a later sign-in or sign-out only updates the user.
  useEffect(() => {
    if (!gaReady) return;
    initGtag(user?.role === 'CUSTOMER' ? user.id : null);
  }, [gaReady, user]);

  // Our own page views (see lib/analytics). The title is read a tick later,
  // after the new page has set it.
  useEffect(() => {
    if (!gaReady) return;
    const t = window.setTimeout(() => trackPageView(window.location.href, document.title), 0);
    return () => window.clearTimeout(t);
  }, [gaReady, pathname]);

  if (!allowed) return null;
  return (
    <>
      <Analytics />
      <SpeedInsights />
      {gaReady && (
        <Script
          id="ga4"
          src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID!)}`}
          strategy="afterInteractive"
        />
      )}
    </>
  );
}
