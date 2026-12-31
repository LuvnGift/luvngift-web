import {
  toCountryCode,
  trafficSourceFromLanding,
  type LandingEventInput,
} from '@luvngift/shared';
import { isInSection, isPrefetchRequest } from '@/lib/auth-redirect';
import { serverApiHeaders } from '@/lib/api-fetch';

/**
 * Counts arrivals from outside the site, for EVERY visitor, from our own web
 * server (middleware): no cookie, no id and nothing on the device, so the count
 * does not depend on the cookie banner. Admin → Sources shows it beside the
 * sign-ups and orders each source brought.
 *
 * Only a landing with an external referrer or UTM tags is counted. A visit
 * with neither ("direct") is not: without a cookie, every typed address and
 * every new tab would count again. Direct visits show in GA4 and, for sign-ups
 * and orders, in the attribution the browser sends.
 */

/** Never counted: the team's pages, credential links, and auth plumbing. */
const SKIP_SECTIONS = ['/admin', '/ops', '/vendor', '/auth', '/unsubscribe', '/reset-password', '/verify-email', '/2fa', '/error'];

const TIMEOUT_MS = 3000;

export interface LandingRequest {
  method: string;
  url: string;
  pathname: string;
  host: string;
  headers: Headers;
  /** From next/server `userAgent(request)`. */
  isBot: boolean;
  deviceType: string | undefined;
}

/** Pure: the landing to count for this request, or null. */
export function landingEventFor(req: LandingRequest): LandingEventInput | null {
  if (req.method !== 'GET' || req.isBot) return null;
  if (isPrefetchRequest(req.headers) || req.headers.get('rsc')) return null;
  const dest = req.headers.get('sec-fetch-dest');
  if (dest && dest !== 'document') return null;
  if (SKIP_SECTIONS.some((s) => isInSection(req.pathname, s))) return null;

  const source = trafficSourceFromLanding({
    url: req.url,
    referrer: req.headers.get('referer'),
    ownHost: req.host,
  });
  if (!source || source.source === 'direct') return null;
  return {
    source: source.source,
    medium: source.medium,
    campaign: source.campaign,
    referrer: source.referrer,
    landingPath: source.landingPath ?? req.pathname,
    country: toCountryCode(req.headers.get('x-vercel-ip-country')),
    device: req.deviceType === 'mobile' || req.deviceType === 'tablet' ? req.deviceType : 'desktop',
  };
}

/** Sends one count to the API. Never throws: it runs after the page is served. */
export async function sendLanding(event: LandingEventInput): Promise<void> {
  const api = process.env.NEXT_PUBLIC_API_URL;
  const headers = serverApiHeaders();
  // Without the shared secret the API answers 404, so do not knock.
  if (!api || Object.keys(headers).length === 0) return;
  try {
    await fetch(`${api}/api/v1/traffic/landings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // A count, not worth an error.
  }
}
