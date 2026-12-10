import { describe, it, expect } from 'vitest';
import { parseOrderListParams, withOrderListParams } from './admin-order-tabs';

const parse = (qs: string) => parseOrderListParams(new URLSearchParams(qs));

describe('parseOrderListParams', () => {
  it('opens on "Needs action", newest first, page 1', () => {
    expect(parse('')).toEqual({ tab: 'needs-action', q: '', sort: 'newest', page: 1, customised: false });
  });

  it('reads a full view from the URL', () => {
    expect(parse('tab=shipped&q=ada&sort=oldest&page=3')).toEqual({
      tab: 'shipped', q: 'ada', sort: 'oldest', page: 3, customised: false,
    });
  });

  it('ignores malformed values rather than breaking the page', () => {
    expect(parse('tab=archived&sort=sideways&page=-2')).toEqual({
      tab: 'needs-action', q: '', sort: 'newest', page: 1, customised: false,
    });
  });

  it('reads the customised filter only from customised=true', () => {
    expect(parse('customised=true').customised).toBe(true);
    expect(parse('customised=yes').customised).toBe(false);
  });
});

describe('withOrderListParams', () => {
  it('keeps the ?order= deep link while changing tab', () => {
    expect(withOrderListParams('order=cabc123', { tab: 'processing', page: 1 })).toBe(
      'order=cabc123&tab=processing',
    );
  });

  it('drops defaults so the URL stays short', () => {
    expect(withOrderListParams('tab=shipped&q=ada&page=3', { tab: 'needs-action', q: '', page: 1 })).toBe('');
  });

  it('adds the customised filter, and drops it when turned off', () => {
    expect(withOrderListParams('tab=shipped', { customised: true, page: 1 })).toBe('tab=shipped&customised=true');
    expect(withOrderListParams('tab=shipped&customised=true', { customised: false })).toBe('tab=shipped');
  });
});
