/**
 * Carries the sign-up page's marketing box across the Google redirect.
 *
 * Kept in this tab's sessionStorage (it survives the round trip to Google and
 * back in the same tab) and sent with the code exchange, which only our own
 * page can make. It deliberately does NOT travel in the Google URL: a crafted
 * link could then sign someone up who never ticked the box.
 *
 * Read once and cleared, and ignored when stale, so a box ticked one day can
 * never apply to a different sign-in later.
 */
const KEY = 'luvngift.googleSignupOptIn';
const MAX_AGE_MS = 30 * 60 * 1000;

export function rememberGoogleOptIn(optIn: boolean): void {
  try {
    if (optIn) sessionStorage.setItem(KEY, String(Date.now()));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private mode: the box is lost and the site-wide prompt asks later instead.
  }
}

export function takeGoogleOptIn(now = Date.now()): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return Number.isFinite(at) && at > 0 && now - at <= MAX_AGE_MS;
  } catch {
    return false;
  }
}
