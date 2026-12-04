import { NextRequest, NextResponse } from 'next/server';
import { toCountryCode, type GeoCountryResponse } from '@luvngift/shared';

/**
 * The country the caller's IP address points to, from the header Vercel adds
 * to every request (absent locally, so this answers null in development).
 *
 * A guess, used only to show prices in a likely currency and to pre-fill the
 * billing form before the buyer has saved a billing country. Nothing is stored
 * and no cookie is set. The web app and the mobile app both read it.
 */
export const dynamic = 'force-dynamic';

const GEO_COUNTRY_HEADER = 'x-vercel-ip-country';

export function GET(request: NextRequest) {
  const data: GeoCountryResponse = {
    country: toCountryCode(request.headers.get(GEO_COUNTRY_HEADER)),
  };
  // Per visitor, so never cached by a CDN.
  return NextResponse.json({ success: true, data }, { headers: { 'cache-control': 'private, no-store' } });
}
