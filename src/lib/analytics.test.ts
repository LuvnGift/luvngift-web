import { describe, expect, it } from 'vitest';
import { analyticsAllowed } from './analytics-consent';
import { cleanPageLocation, isPrivatePath } from './analytics';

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
