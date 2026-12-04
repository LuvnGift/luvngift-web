import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

const GEO_COUNTRY_HEADER = 'x-vercel-ip-country';

const call = async (country?: string) => {
  const headers = new Headers();
  if (country !== undefined) headers.set(GEO_COUNTRY_HEADER, country);
  const res = GET(new NextRequest('https://luvngift.com/api/geo', { headers }));
  return { res, body: await res.json() };
};

describe('GET /api/geo', () => {
  it('returns the ISO country Vercel reports', async () => {
    const { body } = await call('DE');
    expect(body).toEqual({ success: true, data: { country: 'DE' } });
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
