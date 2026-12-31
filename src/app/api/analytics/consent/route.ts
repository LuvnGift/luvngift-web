import { NextRequest, NextResponse } from 'next/server';
import { consentAnswerSchema, toCountryCode } from '@luvngift/shared';
import { serverApiHeaders } from '@/lib/api-fetch';

/**
 * Counts one cookie-banner answer: forwarded to the API with the visitor's
 * country (from Vercel's header), counted per day and country, no id kept.
 * The API route only accepts our own server (trusted-server header).
 *
 * Always answers 204: the banner never waits on this, and a refusal here would
 * only tell a scraper which bodies we accept.
 */
export const dynamic = 'force-dynamic';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '';
const TIMEOUT_MS = 3000;

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  return !origin || origin === request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  if (!API_URL || !sameOrigin(request)) return done;
  const parsed = consentAnswerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return done;
  try {
    await fetch(`${API_URL}/api/v1/traffic/consent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...serverApiHeaders() },
      body: JSON.stringify({ ...parsed.data, country: toCountryCode(request.headers.get('x-vercel-ip-country')) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // A count, not worth an error.
  }
  return done;
}
