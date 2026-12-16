import { describe, expect, it } from 'vitest';
import { bundleLinesSchema } from '@luvngift/shared';
import { bundleFormSchema, linesCost, pickedLineText, toBundleLines } from './bundle-form';

/**
 * The bundle form's lines must convert to what the API validates
 * (bundleLinesSchema in @luvngift/shared), or a save fails with an opaque 400.
 */

const RICE = 'ckrice00000000000000000001';
const OIL = 'ckoil000000000000000000001';

const base = {
  occasionId: 'occ_1',
  name: 'Detty December',
  description: 'A festive hamper for the season.',
  estimatedDeliveryDays: 7,
  images: [{ url: 'https://example.com/a.jpg' }],
  seoBody: '',
  faqs: [],
};

const catalogue = [
  { id: RICE, price: 30_000_00, currency: 'NGN', isActive: true },
  { id: OIL, price: 5_000_00, currency: 'NGN', isActive: true },
];

describe('bundle form lines', () => {
  it('converts to catalogue lines the shared schema accepts', () => {
    const form = bundleFormSchema.parse({
      ...base,
      items: [
        { customItemId: RICE, name: 'Rice 5kg', description: '', quantity: '2' },
        { customItemId: OIL, name: 'Groundnut oil', description: '1 litre', quantity: 1 },
      ],
    });
    const lines = toBundleLines(form.items);
    expect(bundleLinesSchema.safeParse(lines).success).toBe(true);
    expect(lines[0]).toEqual({ customItemId: RICE, quantity: 2, name: 'Rice 5kg', description: undefined });
  });

  it('refuses a line not picked from the catalogue', () => {
    const result = bundleFormSchema.safeParse({
      ...base,
      items: [{ customItemId: '', name: 'Rice', description: '', quantity: 1 }],
    });
    expect(result.success).toBe(false);
  });

  it('refuses the same catalogue item twice', () => {
    const line = { customItemId: RICE, name: 'Rice 5kg', description: '', quantity: 1 };
    expect(bundleFormSchema.safeParse({ ...base, items: [line, line] }).success).toBe(false);
  });
});

describe('linesCost', () => {
  it('adds up catalogue cost times quantity', () => {
    expect(linesCost([{ customItemId: RICE, quantity: 2 }, { customItemId: OIL, quantity: 3 }], catalogue)).toBe(
      75_000_00,
    );
  });

  it('is unknown while a line is unpicked, or its item inactive or not costed in naira', () => {
    expect(linesCost([{ customItemId: '', quantity: 1 }], catalogue)).toBeNull();
    expect(linesCost([{ customItemId: RICE, quantity: 1 }], [{ ...catalogue[0], isActive: false }])).toBeNull();
    expect(linesCost([{ customItemId: RICE, quantity: 1 }], [{ ...catalogue[0], currency: 'CAD' }])).toBeNull();
  });
});

describe('picking a catalogue item for a line', () => {
  const spaghetti = { id: OIL, name: 'Golden Penny Spaghetti', description: '500g pack' };

  it('takes the new item’s name and description when the line was another item', () => {
    // The line's name no longer matches its old item's catalogue name (renamed or edited).
    const current = { customItemId: RICE, name: 'Premium Rice', description: 'Our pick' };
    expect(pickedLineText(current, spaghetti)).toEqual({ name: 'Golden Penny Spaghetti', description: '500g pack' });
  });

  it('names a legacy free-text line after the item it is linked to', () => {
    const current = { customItemId: '', name: 'Rice', description: '' };
    expect(pickedLineText(current, spaghetti)?.name).toBe('Golden Penny Spaghetti');
  });

  it('clears a description the new item does not have', () => {
    const current = { customItemId: RICE, name: 'Rice', description: '5kg bag' };
    expect(pickedLineText(current, { id: OIL, name: 'Oil', description: null })).toEqual({ name: 'Oil', description: '' });
  });

  it('keeps an edited name when the same item is picked again', () => {
    const current = { customItemId: OIL, name: 'Spaghetti for the kids', description: '' };
    expect(pickedLineText(current, spaghetti)).toBeNull();
  });
});
