'use client';

import {
  gaIdsSchema,
  isWithinLastTouchWindow,
  replacesLastTouch,
  trafficSourceFromLanding,
  trafficSourceSchema,
  type GaIdsInput,
  type TrafficSource,
  type TrafficSourceInput,
} from '@luvngift/shared';

/**
 * Where this visitor came from, sent with a sign-up, an order and a
 * subscription so Admin → Sources can say which source brings paying customers.
 *
 *  - The landing of THIS visit is worked out once per page load and held in
 *    memory only (`captureLanding`). Nothing is written to the device for it.
 *  - Only when analytics are allowed is it kept across visits, in
 *    localStorage: the FIRST touch (credited with the sign-up) and the LAST
 *    real touch within `LAST_TOUCH_WINDOW_DAYS` (credited with an order).
 *    Withdrawing consent deletes both (`clearStoredAttribution`).
 */

const FIRST_KEY = 'luvngift.firstTouch';
const LAST_KEY = 'luvngift.lastTouch';

let sessionLanding: TrafficSource | null = null;

function read(key: string): TrafficSource | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = trafficSourceSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as TrafficSource) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: TrafficSource) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or a full quota: attribution is never worth an error.
  }
}

/**
 * Reads this page load's landing (UTM tags, then the referrer). A page reached
 * from the site itself, or a return from Google sign-in or Stripe, is not a
 * landing and keeps the one already held.
 */
export function captureLanding(now: Date = new Date()): TrafficSource | null {
  if (typeof window === 'undefined') return null;
  const landing = trafficSourceFromLanding({
    url: window.location.href,
    referrer: document.referrer || null,
    ownHost: window.location.host,
    at: now,
  });
  if (landing) sessionLanding = landing;
  return landing;
}

/** Stores this visit's landing as first and last touch. Call only when analytics are allowed. */
export function persistAttribution(): void {
  if (typeof window === 'undefined' || !sessionLanding) return;
  if (!read(FIRST_KEY)) write(FIRST_KEY, sessionLanding);
  if (replacesLastTouch(sessionLanding, read(LAST_KEY))) write(LAST_KEY, sessionLanding);
}

export function clearStoredAttribution(): void {
  try {
    window.localStorage.removeItem(FIRST_KEY);
    window.localStorage.removeItem(LAST_KEY);
  } catch {
    // nothing to clear
  }
}

function asInput(t: TrafficSource | null): TrafficSourceInput | undefined {
  if (!t) return undefined;
  const parsed = trafficSourceSchema.safeParse(t);
  return parsed.success ? parsed.data : undefined;
}

/** A sign-up is credited with the visitor's first touch. */
export function signupTrafficSource(): TrafficSourceInput | undefined {
  if (typeof window === 'undefined') return undefined;
  return asInput(read(FIRST_KEY) ?? sessionLanding);
}

/**
 * An order or subscription is credited with the last real touch in the window.
 * A direct visit this time does not hide the ad clicked last week.
 */
export function orderTrafficSource(now: Date = new Date()): TrafficSourceInput | undefined {
  if (typeof window === 'undefined') return undefined;
  const last = read(LAST_KEY);
  if (last && isWithinLastTouchWindow(last, now)) {
    return asInput(sessionLanding && replacesLastTouch(sessionLanding, last) ? sessionLanding : last);
  }
  return asInput(sessionLanding);
}

// ── GA4 ids, so the server can report the purchase ───────────────────────────

/** `_ga` = "GA1.1.1234567890.1700000000" → "1234567890.1700000000". */
export function gaClientIdFromCookie(value: string | null | undefined): string | null {
  const m = value?.match(/^GA\d\.\d+\.(\d{1,20}\.\d{1,20})$/);
  return m ? m[1] : null;
}

/**
 * `_ga_<stream>`: "GS1.1.1700000000.3.1.…" (older) or "GS2.1.s1700000000$o3$g1…"
 * (newer) → "1700000000".
 */
export function gaSessionIdFromCookie(value: string | null | undefined): string | null {
  if (!value) return null;
  const v2 = value.match(/^GS2\.\d+\.s(\d{1,20})(?:\$|$)/);
  if (v2) return v2[1];
  const v1 = value.match(/^GS1\.\d+\.(\d{1,20})\./);
  return v1 ? v1[1] : null;
}

function cookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&')}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** The GA ids for an order, or undefined when GA is not running here. */
export function gaIds(measurementId: string | undefined): GaIdsInput | undefined {
  if (typeof document === 'undefined' || !measurementId) return undefined;
  const clientId = gaClientIdFromCookie(cookie('_ga'));
  if (!clientId) return undefined;
  const sessionId = gaSessionIdFromCookie(cookie(`_ga_${measurementId.replace(/^G-/, '')}`));
  const parsed = gaIdsSchema.safeParse({ clientId, ...(sessionId ? { sessionId } : {}) });
  return parsed.success ? parsed.data : undefined;
}

// ── Request fields ────────────────────────────────────────────────────────────

/** `{ trafficSource }` to spread into a request body, or nothing. */
export function withSource(source: TrafficSourceInput | undefined): { trafficSource?: TrafficSourceInput } {
  return source ? { trafficSource: source } : {};
}

/**
 * What an order request carries: the source, and GA's ids while GA4 runs here
 * so the API can report the purchase. Read from `NEXT_PUBLIC_GA_MEASUREMENT_ID`
 * directly: this module must not load the gtag wrapper.
 */
export function orderAttribution(now: Date = new Date()): { trafficSource?: TrafficSourceInput; ga?: GaIdsInput } {
  const ga = gaIds(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || undefined);
  return { ...withSource(orderTrafficSource(now)), ...(ga ? { ga } : {}) };
}

/** Test seam. */
export function resetAttributionForTests(): void {
  sessionLanding = null;
}
