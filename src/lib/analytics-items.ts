/**
 * GA4 item shapes. A plain module (no 'use client'), so server-rendered pages
 * can build an event's items and hand them to <TrackOnView>.
 */
export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_category?: string;
  /** Major units of the event's currency. */
  price?: number;
  quantity?: number;
  index?: number;
}

/** A bundle as a GA4 item. `price` in major units when known. */
export function bundleItem(bundle: { id: string; name: string }, price?: number): AnalyticsItem {
  return { item_id: bundle.id, item_name: bundle.name, item_category: 'bundle', ...(price != null ? { price } : {}) };
}
