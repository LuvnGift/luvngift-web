import { describe, expect, it } from 'vitest';
import { adminOrderHref, isOrderId, parseOrderSection, sectionsFor } from './admin-order-sections';

const custom = { quoteStatus: 'QUOTED' };
const bundle = { quoteStatus: null };

describe('sectionsFor', () => {
  it('shows the conversation only on a custom request', () => {
    expect(sectionsFor(custom).map((s) => s.id)).toContain('conversation');
    expect(sectionsFor(bundle).map((s) => s.id)).not.toContain('conversation');
  });
});

describe('parseOrderSection', () => {
  it('reads a tab that applies', () => {
    expect(parseOrderSection('money', bundle)).toBe('money');
    expect(parseOrderSection('conversation', custom)).toBe('conversation');
  });

  it('falls back to Overview for a missing, unknown or inapplicable tab', () => {
    expect(parseOrderSection(null, bundle)).toBe('overview');
    expect(parseOrderSection('nope', bundle)).toBe('overview');
    expect(parseOrderSection('conversation', bundle)).toBe('overview');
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
