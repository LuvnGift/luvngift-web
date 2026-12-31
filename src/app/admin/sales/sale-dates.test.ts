import { describe, it, expect } from 'vitest';
import { createSaleSchema } from '@luvngift/shared';
import { fromLocalInput, toLocalInput } from './sale-dates';

describe('sale dates', () => {
  it('round-trips a local datetime-local value through an ISO instant', () => {
    const iso = fromLocalInput('2026-11-27T05:30');
    expect(iso).toMatch(/Z$/);
    expect(toLocalInput(iso)).toBe('2026-11-27T05:30');
  });

  it('gives empty for empty or unreadable input', () => {
    expect(fromLocalInput('')).toBe('');
    expect(fromLocalInput('not a date')).toBe('');
    expect(toLocalInput('nope')).toBe('');
  });

  it('produces what the shared create schema accepts', () => {
    const parsed = createSaleSchema.safeParse({
      name: 'Black Friday',
      percent: 20,
      startsAt: fromLocalInput('2026-11-27T00:00'),
      endsAt: fromLocalInput('2026-11-30T23:59'),
      bundleIds: ['b1'],
    });
    expect(parsed.success).toBe(true);
  });
});
