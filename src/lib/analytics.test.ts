import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyticsAllowed } from './analytics-consent';
import { analyticsIdentity, cleanPageLocation, gaBlocked, isPrivatePath } from './analytics';

describe('analyticsAllowed', () => {
  it('the visitor’s own answer always wins', () => {
    expect(analyticsAllowed('all', true)).toBe(true);
    expect(analyticsAllowed('essential', false)).toBe(false);
  });

  it('with no answer, only regions that need no yes run analytics', () => {
    expect(analyticsAllowed(null, true)).toBe(false);
    expect(analyticsAllowed(null, false)).toBe(true);
  });
});

describe('what Google may see of an address', () => {
  it('keeps the path and UTM tags, drops everything else', () => {
    expect(
      cleanPageLocation('https://www.luvngift.com/bundles/x?utm_source=ig&email=a@b.com&utm_campaign=v&order=1'),
    ).toBe('https://www.luvngift.com/bundles/x?utm_source=ig&utm_campaign=v');
    expect(cleanPageLocation('https://www.luvngift.com/occasions')).toBe('https://www.luvngift.com/occasions');
  });

  it('never sends a page whose address is a credential, or a team page', () => {
    for (const path of [
      '/vendor/orders/abc123token',
      '/vendor/bank-details/tok',
      '/unsubscribe/tok',
      '/reset-password?token=t',
      '/verify-email?token=t',
      '/admin/orders',
      '/ops',
      '/auth/callback',
    ]) {
      expect(cleanPageLocation(`https://www.luvngift.com${path}`)).toBeNull();
    }
  });

  it('matches whole sections only', () => {
    expect(isPrivatePath('/vendors-we-love')).toBe(false);
    expect(isPrivatePath('/become-a-vendor')).toBe(false);
    expect(isPrivatePath('/admin')).toBe(true);
  });
});

describe('who analytics may follow', () => {
  it('waits while a signed-in account is still loading', () => {
    // Its first page view used to go out as a visitor's, team accounts included.
    expect(analyticsIdentity(true, null)).toBe('pending');
  });

  it('follows visitors and customers, never a team account', () => {
    expect(analyticsIdentity(false, null)).toBe('visitor');
    expect(analyticsIdentity(true, { role: 'CUSTOMER' })).toBe('customer');
    expect(analyticsIdentity(true, { role: 'ADMIN' })).toBe('team');
    expect(analyticsIdentity(true, { role: 'STAFF' })).toBe('team');
  });
});

describe('when GA is switched off entirely', () => {
  it('on a page whose address is a credential or the team’s', () => {
    // GA's automatic events read the raw address, so they must not run here.
    expect(gaBlocked(false, 'https://www.luvngift.com/vendor/orders/secret-token')).toBe(true);
    expect(gaBlocked(false, 'https://www.luvngift.com/unsubscribe/secret-token')).toBe(true);
    expect(gaBlocked(false, 'https://www.luvngift.com/reset-password?token=secret')).toBe(true);
    expect(gaBlocked(false, 'https://www.luvngift.com/admin/orders')).toBe(true);
  });

  it('for a team account anywhere', () => {
    expect(gaBlocked(true, 'https://www.luvngift.com/occasions')).toBe(true);
  });

  it('never on an ordinary page for a visitor or customer', () => {
    expect(gaBlocked(false, 'https://www.luvngift.com/occasions?utm_source=instagram')).toBe(false);
  });
});

describe('GA set-up', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('switches GA’s own page view off site-wide, before configuring the tag', async () => {
    // In `config` alone our real tag ignored it and counted every direct page load twice.
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-TEST000000');
    vi.stubGlobal('window', { location: { href: 'https://www.luvngift.com/faq' } });
    const { initGtag } = await import('./analytics');

    initGtag(null);

    const calls = ((window as unknown as { dataLayer: IArguments[] }).dataLayer).map((a) => Array.from(a));
    const set = calls.findIndex((c) => c[0] === 'set' && (c[1] as { send_page_view?: boolean })?.send_page_view === false);
    const config = calls.findIndex((c) => c[0] === 'config');
    expect(set).toBeGreaterThan(-1);
    expect(set).toBeLessThan(config);
  });
});
