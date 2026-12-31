import type { TrafficReport, TrafficReportRow } from '@luvngift/shared';

/**
 * Paid orders + subscriptions per 100 arrivals, one decimal, or null when the
 * source brought no counted arrivals (so it cannot be read as a rate).
 */
export function conversion(r: Pick<TrafficReportRow, 'landings' | 'paidOrders' | 'subscriptions'>): string | null {
  if (r.landings <= 0) return null;
  return (Math.round(((r.paidOrders + r.subscriptions) / r.landings) * 1000) / 10).toFixed(1);
}

/** Share of banner answers that allowed analytics, as a whole percent, or null with no answers. */
export function consentShare(c: TrafficReport['consent']): number | null {
  const total = c.all + c.essential;
  return total > 0 ? Math.round((c.all / total) * 100) : null;
}

/** The site's address for tracked links. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.luvngift.com').replace(/\/$/, '');

/**
 * A link to `path` on the site with UTM tags, lower-cased and trimmed the way
 * the tracker reads them. Null until there is a source; a path that is not one
 * of ours (no leading slash) is refused.
 */
export function trackedLink(input: { path: string; source: string; medium: string; campaign: string; content?: string }) {
  const source = input.source.trim().toLowerCase();
  if (!source) return null;
  const path = input.path.trim() || '/';
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  const url = new URL(path, SITE_URL);
  url.searchParams.set('utm_source', source);
  const add = (key: string, value: string | undefined) => {
    const v = value?.trim().toLowerCase();
    if (v) url.searchParams.set(key, v);
  };
  add('utm_medium', input.medium);
  add('utm_campaign', input.campaign);
  add('utm_content', input.content);
  return url.toString();
}
