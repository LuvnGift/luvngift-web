import { beforeEach, describe, expect, it } from 'vitest';
import {
  PENDING_CHECKOUT_KEY,
  PENDING_CHECKOUT_MAX_AGE_MS,
  clearPendingCheckout,
  markPendingCheckoutResumed,
  pendingCheckoutFor,
  readPendingCheckout,
  savePendingCheckout,
} from './pending-checkout';
import { isAuthPage, postSignInPath, rememberGoogleReturn, takeGoogleReturn, withRedirect } from './auth-return';

// The tests run in Node: give them the two browser stores these modules use.
function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}
Object.assign(globalThis, { localStorage: memoryStorage(), sessionStorage: memoryStorage() });

const NOW = 1_800_000_000_000;
const bundle = {
  kind: 'bundle' as const,
  returnPath: '/bundles/birthday-box',
  label: 'Birthday Box',
  data: { firstName: 'Ada', state: 'Lagos' },
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('pending checkout', () => {
  it('round-trips what was saved', () => {
    expect(savePendingCheckout(bundle, NOW)).toBe('/bundles/birthday-box');
    expect(readPendingCheckout(NOW)).toMatchObject({ ...bundle, savedAt: NOW });
  });

  it('is gone after 2 hours, and removed', () => {
    expect(PENDING_CHECKOUT_MAX_AGE_MS).toBe(2 * 60 * 60 * 1000);
    savePendingCheckout(bundle, NOW);
    expect(readPendingCheckout(NOW + PENDING_CHECKOUT_MAX_AGE_MS)).not.toBeNull();
    expect(readPendingCheckout(NOW + PENDING_CHECKOUT_MAX_AGE_MS + 1)).toBeNull();
    expect(localStorage.getItem(PENDING_CHECKOUT_KEY)).toBeNull();
  });

  it('never stores an off-site return path', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example']) {
      expect(savePendingCheckout({ ...bundle, returnPath: bad }, NOW)).toBe('/');
    }
  });

  it('refuses an off-site path written straight into storage', () => {
    localStorage.setItem(
      PENDING_CHECKOUT_KEY,
      JSON.stringify({ ...bundle, returnPath: '//evil.example', savedAt: NOW }),
    );
    expect(readPendingCheckout(NOW)).toBeNull();
  });

  it('drops malformed records', () => {
    localStorage.setItem(PENDING_CHECKOUT_KEY, '{not json');
    expect(readPendingCheckout(NOW)).toBeNull();
    localStorage.setItem(PENDING_CHECKOUT_KEY, JSON.stringify({ ...bundle, kind: 'other', savedAt: NOW }));
    expect(readPendingCheckout(NOW)).toBeNull();
    localStorage.setItem(PENDING_CHECKOUT_KEY, JSON.stringify({ ...bundle, data: [], savedAt: NOW }));
    expect(readPendingCheckout(NOW)).toBeNull();
  });

  it('matches only the same kind and page', () => {
    savePendingCheckout(bundle, NOW);
    expect(pendingCheckoutFor('bundle', '/bundles/birthday-box', NOW)).not.toBeNull();
    expect(pendingCheckoutFor('bundle', '/bundles/other', NOW)).toBeNull();
    expect(pendingCheckoutFor('custom', '/bundles/birthday-box', NOW)).toBeNull();
  });

  it('is marked resumed once, keeping its data', () => {
    savePendingCheckout(bundle, NOW);
    markPendingCheckoutResumed(NOW);
    expect(readPendingCheckout(NOW)).toMatchObject({ ...bundle, resumed: true });
  });

  it('clears', () => {
    savePendingCheckout(bundle, NOW);
    clearPendingCheckout();
    expect(readPendingCheckout(NOW)).toBeNull();
  });
});

describe('where sign-in leads', () => {
  it('an explicit redirect wins', () => {
    savePendingCheckout(bundle, NOW);
    expect(postSignInPath('/subscriptions/new?plan=x', 'CUSTOMER', NOW)).toBe('/subscriptions/new?plan=x');
  });

  it('a customer with a saved checkout goes back to it', () => {
    savePendingCheckout(bundle, NOW);
    expect(postSignInPath(null, 'CUSTOMER', NOW)).toBe('/bundles/birthday-box');
  });

  it('otherwise home, or the dashboard for an admin', () => {
    expect(postSignInPath(null, 'CUSTOMER', NOW)).toBe('/');
    expect(postSignInPath(null, 'ADMIN', NOW)).toBe('/admin');
  });

  it('team accounts cannot shop, so their saved checkout is dropped', () => {
    savePendingCheckout(bundle, NOW);
    expect(postSignInPath(null, 'ADMIN', NOW)).toBe('/admin');
    expect(readPendingCheckout(NOW)).toBeNull();
    savePendingCheckout(bundle, NOW);
    expect(postSignInPath(null, 'STAFF', NOW)).toBe('/ops');
    expect(readPendingCheckout(NOW)).toBeNull();
  });

  it('ignores an off-site redirect', () => {
    expect(postSignInPath('//evil.example', 'CUSTOMER', NOW)).toBe('/');
  });

  it('withRedirect carries only same-site paths', () => {
    expect(withRedirect('/register', '/bundles/a?x=1')).toBe('/register?redirect=%2Fbundles%2Fa%3Fx%3D1');
    expect(withRedirect('/login?registered=true', '/custom')).toBe('/login?registered=true&redirect=%2Fcustom');
    expect(withRedirect('/register', 'https://evil.example')).toBe('/register');
    expect(withRedirect('/register', null)).toBe('/register');
  });
});

describe('auth pages', () => {
  it('are recognised by section, not prefix', () => {
    expect(isAuthPage('/login')).toBe(true);
    expect(isAuthPage('/auth/callback')).toBe(true);
    expect(isAuthPage('/bundles/x')).toBe(false);
    expect(isAuthPage('/authors')).toBe(false);
  });
});

describe('return path across Google', () => {
  it('is read once', () => {
    rememberGoogleReturn('/custom', NOW);
    expect(takeGoogleReturn(NOW)).toBe('/custom');
    expect(takeGoogleReturn(NOW)).toBeNull();
  });

  it('ignores a stale or off-site value', () => {
    rememberGoogleReturn('/custom', NOW);
    expect(takeGoogleReturn(NOW + 31 * 60 * 1000)).toBeNull();
    rememberGoogleReturn('//evil.example', NOW);
    expect(takeGoogleReturn(NOW)).toBeNull();
  });

  it('a page without a redirect clears an older one', () => {
    rememberGoogleReturn('/custom', NOW);
    rememberGoogleReturn(null, NOW);
    expect(takeGoogleReturn(NOW)).toBeNull();
  });
});
