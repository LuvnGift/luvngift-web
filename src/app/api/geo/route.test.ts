import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

const GEO_COUNTRY_HEADER = 'x-vercel-ip-country';

const call = async (country?: string, region?: string) => {
  const headers = new Headers();
  if (country !== undefined) headers.set(GEO_COUNTRY_HEADER, country);
  if (region !== undefined) headers.set('x-vercel-ip-country-region', region);
  const res = GET(new NextRequest('https://luvngift.com/api/geo', { headers }));
  return { res, body: await res.json() };
};

describe('GET /api/geo', () => {
  it('returns the ISO country Vercel reports', async () => {
    const { body } = await call('DE');
    expect(body).toEqual({ success: true, data: { country: 'DE', consentRequired: true } });
  });

  describe('consentRequired: how the cookie banner asks', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('everyone must say yes first until default-on countries are set', async () => {
      for (const c of ['US', 'CA', 'GB', 'NG']) expect((await call(c)).body.data.consentRequired).toBe(true);
    });

    it('a default-on country gets the notice; the UK, Quebec and unknown still ask', async () => {
      vi.stubEnv('ANALYTICS_DEFAULT_ON_COUNTRIES', 'US,CA');
      expect((await call('US')).body.data.consentRequired).toBe(false);
      expect((await call('CA', 'ON')).body.data.consentRequired).toBe(false);
      expect((await call('CA', 'QC')).body.data.consentRequired).toBe(true);
      expect((await call('GB')).body.data.consentRequired).toBe(true);
      expect((await call()).body.data.consentRequired).toBe(true);
    });
  });

  it('returns null without the header (local development)', async () => {
    const { body } = await call();
    expect(body.data.country).toBeNull();
  });

  it('returns null for a value that is not a country', async () => {
    expect((await call('XX')).body.data.country).toBeNull();
    expect((await call('')).body.data.country).toBeNull();
  });

  it('is never cached by a CDN: the answer is per visitor', async () => {
    const { res } = await call('CA');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });
});
