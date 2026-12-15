import { beforeEach, describe, expect, it } from 'vitest';
import type { BundleItem } from '@luvngift/shared';
import { addOne, editForOrder, isUnedited, linesOf, loadEdit, maxFor, saveEdit, setQuantity } from './bundle-edit';
import { PENDING_CHECKOUT_MAX_AGE_MS } from './pending-checkout';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}
Object.assign(globalThis, { localStorage: memoryStorage() });

const RICE = 'ckrice00000000000000000001';
const OIL = 'ckoil000000000000000000001';
const WINE = 'ckwine00000000000000000001';

const item = (customItemId: string | null, quantity: number) =>
  ({ id: `bi-${customItemId}`, bundleId: 'b1', name: 'x', quantity, customItemId }) as BundleItem;
const ITEMS = [item(RICE, 12), item(OIL, 1)];

describe('editing lines', () => {
  it('starts from the published lines and knows when it is back to them', () => {
    const lines = linesOf(ITEMS);
    expect(lines).toEqual([{ customItemId: RICE, quantity: 12 }, { customItemId: OIL, quantity: 1 }]);
    expect(isUnedited(ITEMS, lines)).toBe(true);
    expect(isUnedited(ITEMS, setQuantity(lines, OIL, 2, 10))).toBe(false);
    expect(isUnedited(ITEMS, setQuantity(setQuantity(lines, OIL, 2, 10), OIL, 1, 10))).toBe(true);
  });

  it('removes a line at zero and adds one at a time', () => {
    const lines = linesOf(ITEMS);
    expect(setQuantity(lines, OIL, 0, 10)).toEqual([{ customItemId: RICE, quantity: 12 }]);
    const added = addOne(addOne(lines, WINE, 10), WINE, 10);
    expect(added.find((l) => l.customItemId === WINE)?.quantity).toBe(2);
  });

  it('caps at the admin limit, but never below what the bundle already holds', () => {
    expect(maxFor(ITEMS, RICE, 10)).toBe(12);
    expect(maxFor(ITEMS, WINE, 10)).toBe(10);
    expect(setQuantity([{ customItemId: WINE, quantity: 1 }], WINE, 99, 10)).toEqual([{ customItemId: WINE, quantity: 10 }]);
  });
});

describe('keeping an edit across sign-in', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips ids and quantities, and clears', () => {
    saveEdit('b1', [{ customItemId: RICE, quantity: 2 }]);
    expect(loadEdit('b1')).toEqual([{ customItemId: RICE, quantity: 2 }]);
    expect(loadEdit('b2')).toBeNull();
    saveEdit('b1', null);
    expect(loadEdit('b1')).toBeNull();
  });

  it('forgets an old or malformed edit', () => {
    saveEdit('b1', [{ customItemId: RICE, quantity: 2 }]);
    expect(loadEdit('b1', Date.now() + PENDING_CHECKOUT_MAX_AGE_MS + 1)).toBeNull();
    localStorage.setItem('luvngift.bundleEdit.b1', JSON.stringify({ savedAt: Date.now(), lines: [{ customItemId: 'x' }] }));
    expect(loadEdit('b1')).toBeNull();
    localStorage.setItem('luvngift.bundleEdit.b1', '{not json');
    expect(loadEdit('b1')).toBeNull();
  });
});

describe('editForOrder', () => {
  const LINES = [{ customItemId: RICE, quantity: 1 }];

  it('adds nothing for the published bundle', () => {
    expect(editForOrder(null, undefined, false)).toEqual({ ok: true, fields: {} });
  });

  it('sends the edit with the price the customer was shown', () => {
    expect(editForOrder(LINES, { usdCents: 4200, belowMinimum: false }, false)).toEqual({
      ok: true,
      fields: { items: LINES, expectedBundlePrice: 4200 },
    });
  });

  it('never falls back to the original bundle while an edit has no price', () => {
    expect(editForOrder(LINES, undefined, false)).toMatchObject({ ok: false, message: expect.stringContaining('loading') });
    expect(editForOrder(LINES, undefined, true)).toMatchObject({ ok: false, message: expect.stringContaining("couldn't price") });
  });

  it('refuses an edit below the minimum', () => {
    expect(editForOrder(LINES, { usdCents: 100, belowMinimum: true }, false)).toMatchObject({ ok: false });
  });
});
