'use client';

import { useQuery } from '@tanstack/react-query';
import type { GeoCountryResponse } from '@luvngift/shared';

/** Short: it only chooses a likely currency, so a slow answer is not worth waiting for. */
const GEO_TIMEOUT_MS = 2500;

async function fetchGeoCountry(): Promise<string | null> {
  // Plain fetch, not the API client: this is the web app's own route, and the
  // client's auth refresh handling has nothing to do here.
  const res = await fetch('/api/geo', { signal: AbortSignal.timeout(GEO_TIMEOUT_MS) });
  if (!res.ok) return null;
  const body = (await res.json()) as { data?: GeoCountryResponse };
  return body.data?.country ?? null;
}

/**
 * The country the visitor's IP points to (or null). Only asked while there is
 * no saved billing country, since a saved one always decides the currency.
 * `settled` is true once there is an answer or there will be none, so callers
 * can stop showing a skeleton.
 */
export function useGeoCountry(enabled: boolean) {
  const query = useQuery({
    queryKey: ['geo-country'],
    queryFn: fetchGeoCountry,
    enabled,
    staleTime: Infinity,
    retry: false,
  });
  return {
    country: query.data ?? null,
    settled: !enabled || query.isSuccess || query.isError,
  };
}
