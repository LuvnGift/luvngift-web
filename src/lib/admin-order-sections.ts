/**
 * The tabs of the admin order page (`/admin/orders/[id]`), and which ones an
 * order gets. The tab lives in the URL (`?tab=`), so a link can open an order
 * straight on the part that needs work (the Fulfilment board does).
 */

export const ORDER_SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'fulfilment', label: 'Fulfilment' },
  { id: 'money', label: 'Money' },
  { id: 'conversation', label: 'Conversation' },
  { id: 'activity', label: 'Notes & activity' },
] as const;

export type OrderSection = (typeof ORDER_SECTIONS)[number]['id'];

/**
 * Every order has every tab. The conversation used to be custom-only; since
 * 2026-12-29 bundle orders and subscription deliveries have a message thread
 * too (without quotes). Kept as a function so a tab can be order-specific again.
 */
export function sectionsFor(_order: { quoteStatus?: string | null }) {
  return [...ORDER_SECTIONS];
}

/** A tab named in a link, if it is one (the `?order=` redirect keeps it). */
export const asOrderSection = (value: string | null): OrderSection | undefined =>
  ORDER_SECTIONS.find((s) => s.id === value)?.id;

/** The tab named in the URL, or Overview when it is missing or does not apply. */
export function parseOrderSection(
  value: string | null,
  order: { quoteStatus?: string | null },
): OrderSection {
  const match = sectionsFor(order).find((s) => s.id === value);
  return match ? match.id : 'overview';
}

/** The page for one order, optionally opened on a tab. */
export function adminOrderHref(orderId: string, section?: OrderSection): string {
  const base = `/admin/orders/${orderId}`;
  return section && section !== 'overview' ? `${base}?tab=${section}` : base;
}

/** An order id as Prisma writes it (cuid), so a bad deep link never reaches the API. */
export const isOrderId = (value: string | null): value is string =>
  Boolean(value && /^[a-z0-9]{25}$/.test(value));
