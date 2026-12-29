import { describe, expect, it } from 'vitest';
import { adminOrderHref, asOrderSection, isOrderId, parseOrderSection, sectionsFor } from './admin-order-sections';

const custom = { quoteStatus: 'QUOTED' };
const bundle = { quoteStatus: null };

describe('sectionsFor', () => {
  // Bundle orders and subscription deliveries have a message thread too.
  it('shows the conversation on every order', () => {
    expect(sectionsFor(custom).map((s) => s.id)).toContain('conversation');
    expect(sectionsFor(bundle).map((s) => s.id)).toContain('conversation');
  });
});

describe('parseOrderSection', () => {
  it('reads a tab that applies', () => {
    expect(parseOrderSection('money', bundle)).toBe('money');
    expect(parseOrderSection('conversation', custom)).toBe('conversation');
    expect(parseOrderSection('conversation', bundle)).toBe('conversation');
  });

  it('falls back to Overview for a missing, unknown or inapplicable tab', () => {
    expect(parseOrderSection(null, bundle)).toBe('overview');
    expect(parseOrderSection('nope', bundle)).toBe('overview');
  });
});

describe('asOrderSection', () => {
  it('keeps a known tab from a link and drops anything else', () => {
    expect(asOrderSection('conversation')).toBe('conversation');
    expect(asOrderSection('../admin')).toBeUndefined();
    expect(asOrderSection(null)).toBeUndefined();
  });
});

describe('adminOrderHref', () => {
  it('links to the order, on a tab when one is given', () => {
    expect(adminOrderHref('abc')).toBe('/admin/orders/abc');
    expect(adminOrderHref('abc', 'overview')).toBe('/admin/orders/abc');
    expect(adminOrderHref('abc', 'fulfilment')).toBe('/admin/orders/abc?tab=fulfilment');
  });
});

describe('isOrderId', () => {
  it('accepts a cuid and nothing else', () => {
    expect(isOrderId('cmj1abcdefghijklmnopqrstu')).toBe(true);
    expect(isOrderId('../admin')).toBe(false);
    expect(isOrderId(null)).toBe(false);
  });
});
