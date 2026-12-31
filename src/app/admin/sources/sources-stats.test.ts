import { describe, expect, it } from 'vitest';
import { trafficSourceFromLanding } from '@luvngift/shared';
import { consentShare, conversion, trackedLink } from './sources-stats';

describe('trackedLink', () => {
  it('builds a link the tracker reads back as the same source', () => {
    const link = trackedLink({ path: '/occasions/valentines', source: ' Instagram ', medium: 'Paid', campaign: 'VDay-2027' })!;
    expect(link).toBe('https://www.luvngift.com/occasions/valentines?utm_source=instagram&utm_medium=paid&utm_campaign=vday-2027');
    expect(trafficSourceFromLanding({ url: link, ownHost: 'www.luvngift.com' })).toMatchObject({
      source: 'instagram',
      medium: 'paid',
      campaign: 'vday-2027',
    });
  });

  it('needs a source and one of our own paths', () => {
    expect(trackedLink({ path: '/', source: '', medium: 'social', campaign: '' })).toBeNull();
    expect(trackedLink({ path: 'https://evil.example', source: 'x', medium: '', campaign: '' })).toBeNull();
    expect(trackedLink({ path: '//evil.example', source: 'x', medium: '', campaign: '' })).toBeNull();
    expect(trackedLink({ path: '', source: 'x', medium: '', campaign: '' })).toBe('https://www.luvngift.com/?utm_source=x');
  });
});

describe('rates', () => {
  it('orders and subscriptions per 100 arrivals', () => {
    expect(conversion({ landings: 200, paidOrders: 3, subscriptions: 1 })).toBe('2.0');
    expect(conversion({ landings: 0, paidOrders: 3, subscriptions: 0 })).toBeNull();
  });

  it('share of banner answers that allowed analytics', () => {
    expect(consentShare({ all: 3, essential: 1 })).toBe(75);
    expect(consentShare({ all: 0, essential: 0 })).toBeNull();
  });
});
