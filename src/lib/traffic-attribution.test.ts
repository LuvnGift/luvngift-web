import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  captureLanding,
  clearStoredAttribution,
  gaClientIdFromCookie,
  gaIds,
  gaSessionIdFromCookie,
  orderAttribution,
  orderTrafficSource,
  persistAttribution,
  resetAttributionForTests,
  signupTrafficSource,
  withSource,
} from './traffic-attribution';

/** A browser just big enough for this module: a URL, a referrer, cookies and localStorage. */
function browser(href: string, referrer = '', cookie = '') {
  const store = new Map<string, string>();
  const url = new URL(href);
  vi.stubGlobal('window', {
    location: { href, host: url.host },
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  vi.stubGlobal('document', { referrer, cookie });
  return {
    store,
    go(nextHref: string, nextReferrer = '') {
      (globalThis as any).window.location = { href: nextHref, host: new URL(nextHref).host };
      (globalThis as any).document.referrer = nextReferrer;
    },
  };
}

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date('2027-01-10T12:00:00Z');

beforeEach(() => resetAttributionForTests());
afterEach(() => vi.unstubAllGlobals());

describe('the visit landing (memory only)', () => {
  it('is sent with a sign-up even when nothing may be stored', () => {
    const b = browser('https://www.luvngift.com/?utm_source=instagram&utm_medium=paid&utm_campaign=vday', 'https://l.instagram.com/');
    captureLanding(T0);
    expect(signupTrafficSource()).toMatchObject({ source: 'instagram', medium: 'paid', campaign: 'vday' });
    expect(orderTrafficSource(T0)).toMatchObject({ source: 'instagram' });
    expect(b.store.size).toBe(0);
  });

  it('a page reached from the site keeps the landing already held', () => {
    const b = browser('https://www.luvngift.com/', 'https://www.google.com/');
    captureLanding(T0);
    b.go('https://www.luvngift.com/bundles/x', 'https://www.luvngift.com/');
    expect(captureLanding(T0)).toBeNull();
    expect(orderTrafficSource(T0)?.source).toBe('google');
  });

  it('sends nothing when there is nothing', () => {
    browser('https://www.luvngift.com/bundles/x', 'https://www.luvngift.com/');
    captureLanding(T0);
    expect(signupTrafficSource()).toBeUndefined();
    expect(withSource(undefined)).toEqual({});
  });
});

describe('stored touches (analytics allowed)', () => {
  it('keeps the first touch for the sign-up and the latest real one for the order', () => {
    const b = browser('https://www.luvngift.com/', 'https://www.google.com/');
    captureLanding(T0);
    persistAttribution();

    // A later visit from an Instagram ad...
    resetAttributionForTests();
    b.go('https://www.luvngift.com/?utm_source=instagram&utm_medium=paid', 'https://l.instagram.com/');
    captureLanding(new Date(T0.getTime() + DAY));
    persistAttribution();

    // ...then a typed address the next day.
    resetAttributionForTests();
    b.go('https://www.luvngift.com/');
    captureLanding(new Date(T0.getTime() + 2 * DAY));
    persistAttribution();

    expect(signupTrafficSource()?.source).toBe('google');
    expect(orderTrafficSource(new Date(T0.getTime() + 2 * DAY))?.source).toBe('instagram');
  });

  it('a touch older than the window no longer gets the order', () => {
    const b = browser('https://www.luvngift.com/', 'https://www.facebook.com/');
    captureLanding(T0);
    persistAttribution();
    resetAttributionForTests();
    b.go('https://www.luvngift.com/x');
    captureLanding(new Date(T0.getTime() + 40 * DAY));
    expect(orderTrafficSource(new Date(T0.getTime() + 40 * DAY))?.source).toBe('direct');
  });

  it('withdrawing consent removes them', () => {
    const b = browser('https://www.luvngift.com/', 'https://www.google.com/');
    captureLanding(T0);
    persistAttribution();
    expect(b.store.size).toBe(2);
    clearStoredAttribution();
    expect(b.store.size).toBe(0);
  });

  it('ignores a stored value that is not a source', () => {
    const b = browser('https://www.luvngift.com/x', 'https://www.luvngift.com/');
    b.store.set('luvngift.firstTouch', '{"source":""}');
    expect(signupTrafficSource()).toBeUndefined();
  });
});

describe('GA ids', () => {
  it('reads the client id from _ga', () => {
    expect(gaClientIdFromCookie('GA1.1.1234567890.1700000000')).toBe('1234567890.1700000000');
    expect(gaClientIdFromCookie('GA1.2.99.88')).toBe('99.88');
    expect(gaClientIdFromCookie('nonsense')).toBeNull();
    expect(gaClientIdFromCookie(undefined)).toBeNull();
  });

  it('reads the session id from both cookie formats', () => {
    expect(gaSessionIdFromCookie('GS1.1.1700000000.3.1.1700000100.0.0.0')).toBe('1700000000');
    expect(gaSessionIdFromCookie('GS2.1.s1700000000$o3$g1$t1700000100$j60$l0$h0')).toBe('1700000000');
    expect(gaSessionIdFromCookie('GS9.x')).toBeNull();
  });

  it('are sent with an order only while GA runs', () => {
    browser('https://www.luvngift.com/', '', '_ga=GA1.1.111.222; _ga_8FTKV2L1BF=GS2.1.s333$o1$g0');
    expect(gaIds('G-8FTKV2L1BF')).toEqual({ clientId: '111.222', sessionId: '333' });
    expect(gaIds(undefined)).toBeUndefined();

    vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-8FTKV2L1BF');
    expect(orderAttribution(T0).ga).toEqual({ clientId: '111.222', sessionId: '333' });
    vi.unstubAllEnvs();
    expect(orderAttribution(T0).ga).toBeUndefined();
  });

  it('no _ga cookie (analytics off) = no ids', () => {
    browser('https://www.luvngift.com/', '', 'cookie_consent=essential');
    expect(gaIds('G-8FTKV2L1BF')).toBeUndefined();
  });
});
