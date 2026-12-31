import { describe, expect, it } from 'vitest';
import { landingEventFor, type LandingRequest } from './landing-counter';

const req = (over: Partial<LandingRequest> & { referer?: string; extra?: Record<string, string> } = {}): LandingRequest => {
  const url = over.url ?? 'https://www.luvngift.com/';
  const headers = new Headers({
    'sec-fetch-dest': 'document',
    'x-vercel-ip-country': 'CA',
    ...(over.referer ? { referer: over.referer } : {}),
    ...(over.extra ?? {}),
  });
  return {
    method: 'GET',
    url,
    pathname: new URL(url).pathname,
    host: 'www.luvngift.com',
    headers,
    isBot: false,
    deviceType: 'mobile',
    ...over,
  };
};

describe('landingEventFor', () => {
  it('counts an arrival from another site, with country and device', () => {
    expect(landingEventFor(req({ url: 'https://www.luvngift.com/occasions/christmas', referer: 'https://www.google.com/' }))).toEqual({
      source: 'google',
      medium: 'organic',
      campaign: null,
      referrer: 'google.com',
      landingPath: '/occasions/christmas',
      country: 'CA',
      device: 'mobile',
    });
  });

  it('counts a tagged link that arrives with no referrer (WhatsApp)', () => {
    expect(landingEventFor(req({ url: 'https://www.luvngift.com/?utm_source=whatsapp&utm_campaign=xmas' }))).toMatchObject({
      source: 'whatsapp',
      campaign: 'xmas',
      referrer: null,
    });
  });

  it('does not count direct visits or pages reached from the site', () => {
    expect(landingEventFor(req())).toBeNull();
    expect(landingEventFor(req({ referer: 'https://www.luvngift.com/bundles' }))).toBeNull();
  });

  it('does not count bots, prefetches, client navigations or non-page requests', () => {
    const fromGoogle = { referer: 'https://www.google.com/' };
    expect(landingEventFor(req({ ...fromGoogle, isBot: true }))).toBeNull();
    expect(landingEventFor(req({ ...fromGoogle, method: 'POST' }))).toBeNull();
    expect(landingEventFor(req({ ...fromGoogle, extra: { 'next-router-prefetch': '1' } }))).toBeNull();
    expect(landingEventFor(req({ ...fromGoogle, extra: { rsc: '1' } }))).toBeNull();
    expect(landingEventFor(req({ ...fromGoogle, extra: { 'sec-fetch-dest': 'image' } }))).toBeNull();
  });

  it('never counts the team’s pages or credential links', () => {
    for (const path of ['/admin', '/ops/orders', '/vendor/orders/tok', '/unsubscribe/tok', '/auth/callback']) {
      expect(landingEventFor(req({ url: `https://www.luvngift.com${path}`, referer: 'https://mail.google.com/' }))).toBeNull();
    }
  });

  it('a return from Google sign-in is not an arrival', () => {
    expect(landingEventFor(req({ url: 'https://www.luvngift.com/', referer: 'https://accounts.google.com/' }))).toBeNull();
  });

  it('a desktop or unknown device is desktop, an unknown country null', () => {
    const e = landingEventFor(req({ referer: 'https://t.co/x', deviceType: undefined, extra: { 'x-vercel-ip-country': '' } }));
    expect(e).toMatchObject({ device: 'desktop', country: null, source: 'x' });
  });
});
