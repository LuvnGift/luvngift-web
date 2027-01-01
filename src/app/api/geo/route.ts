import { NextRequest, NextResponse } from 'next/server';
import {
  analyticsConsentRequired, parseCountryList, toCountryCode, type GeoCountryResponse,
} from '@luvngift/shared';

/**
 * The country the caller's IP address points to, from the header Vercel adds
 * to every request (absent locally, so this answers null in development).
 *
 * A guess, used to show prices in a likely currency, to pre-fill the billing
 * form before the buyer has saved a billing country, and to choose how the
 * cookie banner asks (`consentRequired`). Nothing is stored and no cookie is
 * set. The web app and the mobile app both read it.
 *
 * `consentRequired` follows `analyticsConsentRequired`: the countries in the
 * server-only setting ANALYTICS_DEFAULT_ON_COUNTRIES (e.g. "US,CA") run
 * analytics by default with a notice and a "turn analytics off" link, except
 * Quebec; everyone else, and an unknown country, must say yes first.
 * Unset = everyone.
 */
export const dynamic = 'force-dynamic';

const GEO_COUNTRY_HEADER = 'x-vercel-ip-country';
const GEO_REGION_HEADER = 'x-vercel-ip-country-region';

export function GET(request: NextRequest) {
  const country = toCountryCode(request.headers.get(GEO_COUNTRY_HEADER));
  const data: GeoCountryResponse = {
    country,
    consentRequired: analyticsConsentRequired(
      country,
      request.headers.get(GEO_REGION_HEADER),
      parseCountryList(process.env.ANALYTICS_DEFAULT_ON_COUNTRIES),
    ),
  };
  // Per visitor, so never cached by a CDN.
  return NextResponse.json({ success: true, data }, { headers: { 'cache-control': 'private, no-store' } });
}
