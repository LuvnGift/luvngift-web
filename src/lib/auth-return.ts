import { isInSection, safeNextPath } from './auth-redirect';
import { clearPendingCheckout, readPendingCheckout } from './pending-checkout';

/**
 * Where someone goes after signing in, and how that destination survives the
 * ways in that are not one page: login ↔ register, the verification email, and
 * the round trip to Google.
 */

const AUTH_PAGES = ['/login', '/register', '/2fa', '/forgot-password', '/reset-password', '/verify-email', '/auth'];

/** Sign-in and account-setup pages: never somewhere to come back to after signing in. */
export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some((p) => isInSection(pathname, p));
}

/** `path` with `?redirect=` set to a same-site `redirect`, or `path` as is. */
export function withRedirect(path: string, redirect: string | null | undefined): string {
  const safe = safeNextPath(redirect, '');
  if (!safe) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}redirect=${encodeURIComponent(safe)}`;
}

/**
 * Where to go once signed in. An explicit `?redirect=` wins (alert-email links,
 * the subscribe page). Otherwise a customer with a checkout saved in this
 * browser goes back to it: that covers a new buyer who verified their email in
 * another tab and arrived at a plain /login. Team accounts cannot shop, so a
 * saved checkout is dropped for them rather than left to resurface.
 */
export function postSignInPath(
  redirectParam: string | null | undefined,
  role: string | undefined,
  now = Date.now(),
): string {
  const isCustomer = role === 'CUSTOMER';
  const fallback = role === 'ADMIN' ? '/admin' : '/';
  if (!isCustomer) clearPendingCheckout();

  const explicit = safeNextPath(redirectParam, '');
  if (explicit) return explicit;
  if (!isCustomer) return fallback;
  return readPendingCheckout(now)?.returnPath ?? fallback;
}

/**
 * Carries `?redirect=` across "Continue with Google", which leaves the site.
 * Same pattern as the marketing box (google-signup-consent.ts): this tab's
 * sessionStorage, read once, ignored when stale. Not put in the Google URL or
 * OAuth state, which a crafted link could set.
 */
const GOOGLE_RETURN_KEY = 'luvngift.googleReturn';
const GOOGLE_RETURN_MAX_AGE_MS = 30 * 60 * 1000;

export function rememberGoogleReturn(redirect: string | null | undefined, now = Date.now()): void {
  try {
    const safe = safeNextPath(redirect, '');
    if (safe) sessionStorage.setItem(GOOGLE_RETURN_KEY, JSON.stringify({ path: safe, at: now }));
    else sessionStorage.removeItem(GOOGLE_RETURN_KEY);
  } catch {
    // Private mode: the saved checkout (localStorage) still brings a buyer back.
  }
}

export function takeGoogleReturn(now = Date.now()): string | null {
  try {
    const raw = sessionStorage.getItem(GOOGLE_RETURN_KEY);
    sessionStorage.removeItem(GOOGLE_RETURN_KEY);
    if (!raw) return null;
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof path !== 'string' || typeof at !== 'number') return null;
    if (now - at < 0 || now - at > GOOGLE_RETURN_MAX_AGE_MS) return null;
    return safeNextPath(path, '') || null;
  } catch {
    return null;
  }
}
