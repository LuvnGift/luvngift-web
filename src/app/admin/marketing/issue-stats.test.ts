import { describe, expect, it } from 'vitest';
import { clickRate, pickerBundles, sendThursday } from './issue-stats';

describe('sendThursday', () => {
  it("is the Thursday of the issue's week", () => {
    expect(sendThursday('2026-12-14').toISOString().slice(0, 10)).toBe('2026-12-17');
  });
});

describe('clickRate', () => {
  it('rounds to one decimal and drops a trailing .0', () => {
    expect(clickRate({ sent: 8, clicked: 1 })).toBe('12.5%');
    expect(clickRate({ sent: 4, clicked: 1 })).toBe('25%');
    expect(clickRate({ sent: 0, clicked: 0 })).toBe('0%');
  });
});

describe('pickerBundles', () => {
  const b = (id: string, name: string, over: Record<string, unknown> = {}) => ({
    id,
    name,
    isActive: true,
    occasion: { name: 'Birthday', isActive: true },
    ...over,
  });
  const all = [
    b('1', 'Birthday Joy'),
    b('2', 'Christmas Feast', { occasion: { name: 'Christmas', isActive: true } }),
    b('3', 'Old Box', { isActive: false }),
    b('4', 'Eid Hamper', { occasion: { name: 'Eid', isActive: false } }),
  ];

  it('offers only bundles the email may hold', () => {
    expect(pickerBundles(all, '', []).map((x) => x.id)).toEqual(['1', '2']);
  });

  it('searches names and occasions, case-insensitively', () => {
    expect(pickerBundles(all, 'christ', []).map((x) => x.id)).toEqual(['2']);
    expect(pickerBundles(all, 'BIRTHDAY', []).map((x) => x.id)).toEqual(['1']);
  });

  it('keeps a ticked bundle listed whatever the search', () => {
    expect(pickerBundles(all, 'christ', ['1']).map((x) => x.id)).toEqual(['1', '2']);
  });
});
