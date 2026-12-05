import { safeNextPath } from './auth-redirect';

/**
 * A checkout a signed-out buyer started, kept while they sign in or create an
 * account, so the details they typed are waiting when they come back.
 *
 * localStorage, not sessionStorage: a new buyer has to open the verification
 * email, which usually opens a NEW tab, and sessionStorage is per tab. So it
 * survives that hop, and the same browser offers it again after sign-in.
 *
 * It holds recipient details (name, phone, Nigerian address, message), never
 * card details, points or prices (prices are worked out again at checkout).
 * Because it is personal data in the browser, it is bounded: one record, gone
 * after MAX_AGE_MS, and cleared when the order is placed, when the buyer
 * discards it, and on sign-out.
 */
export type PendingCheckoutKind = 'bundle' | 'custom';

export interface PendingCheckout {
  kind: PendingCheckoutKind;
  /** Same-site path the buyer goes back to, e.g. `/bundles/birthday-box`. */
  returnPath: string;
  /** What they were sending, for the "continue" prompt. */
  label: string;
  data: Record<string, unknown>;
  savedAt: number;
  /** Set once the page has reopened it, so it is not reopened on every visit. */
  resumed?: boolean;
}

export const PENDING_CHECKOUT_KEY = 'luvngift.pendingCheckout';
/**
 * Two hours (user decision 2026-12-04): long enough to register, open the
 * verification email and come back, short enough that recipient details do
 * not linger on a shared computer.
 */
export const PENDING_CHECKOUT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const KINDS: PendingCheckoutKind[] = ['bundle', 'custom'];

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Some privacy modes throw on access.
    return null;
  }
}

/** Saves the checkout and returns the path to come back to (always same-site). */
export function savePendingCheckout(
  input: Omit<PendingCheckout, 'savedAt' | 'resumed'>,
  now = Date.now(),
): string {
  const returnPath = safeNextPath(input.returnPath);
  try {
    storage()?.setItem(
      PENDING_CHECKOUT_KEY,
      JSON.stringify({ ...input, returnPath, savedAt: now } satisfies PendingCheckout),
    );
  } catch {
    // Quota or private mode: the buyer still reaches sign-in, just without the draft.
  }
  return returnPath;
}

/** The saved checkout, or null when there is none, it is stale or it is malformed. */
export function readPendingCheckout(now = Date.now()): PendingCheckout | null {
  const store = storage();
  let raw: string | null = null;
  try {
    raw = store?.getItem(PENDING_CHECKOUT_KEY) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearPendingCheckout();
    return null;
  }

  const p = parsed as Partial<PendingCheckout>;
  const valid =
    !!p &&
    typeof p === 'object' &&
    KINDS.includes(p.kind as PendingCheckoutKind) &&
    typeof p.returnPath === 'string' &&
    // It is read back from storage anyone with the browser can edit, and used as
    // a redirect: re-check it rather than trust what was written.
    safeNextPath(p.returnPath, '') === p.returnPath &&
    typeof p.label === 'string' &&
    !!p.data &&
    typeof p.data === 'object' &&
    !Array.isArray(p.data) &&
    typeof p.savedAt === 'number' &&
    now - p.savedAt >= 0 &&
    now - p.savedAt <= PENDING_CHECKOUT_MAX_AGE_MS;

  if (!valid) {
    clearPendingCheckout();
    return null;
  }
  return p as PendingCheckout;
}

/** The saved checkout if it is of this kind and returns to this path. */
export function pendingCheckoutFor(
  kind: PendingCheckoutKind,
  returnPath: string,
  now = Date.now(),
): PendingCheckout | null {
  const p = readPendingCheckout(now);
  return p && p.kind === kind && p.returnPath === returnPath ? p : null;
}

/** Records that the page reopened it, so it is offered once, not on every visit. */
export function markPendingCheckoutResumed(now = Date.now()): void {
  const p = readPendingCheckout(now);
  if (!p || p.resumed) return;
  try {
    storage()?.setItem(PENDING_CHECKOUT_KEY, JSON.stringify({ ...p, resumed: true }));
  } catch {
    /* nothing to do */
  }
}

export function clearPendingCheckout(): void {
  try {
    storage()?.removeItem(PENDING_CHECKOUT_KEY);
  } catch {
    /* nothing to do */
  }
}
