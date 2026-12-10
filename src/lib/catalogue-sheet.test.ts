import { describe, expect, it } from 'vitest';
import { CATALOGUE_IMPORT_MAX_ROWS, catalogueImportSchema } from '@luvngift/shared';
import { exportRow, parseActive, parseNaira, parseSheet, parseStates, type Cell } from './catalogue-sheet';
import { buildCatalogueWorkbook, readCatalogueFile, toCell } from './catalogue-workbook';

const HEADER: Cell[] = ['ID', 'Name', 'Description', 'Category', 'Cost (₦)', 'Available states', 'Active'];

describe('parseNaira', () => {
  it('reads numbers and naira text to kobo', () => {
    expect(parseNaira(2500)).toEqual({ value: 250_000 });
    expect(parseNaira('₦2,500.50')).toEqual({ value: 250_050 });
    expect(parseNaira('N 1,200')).toEqual({ value: 120_000 });
    expect(parseNaira('2500 NGN')).toEqual({ value: 250_000 });
  });

  it('accepts more than ₦1m (live flowers) up to ₦10m', () => {
    expect(parseNaira(2_500_000)).toEqual({ value: 250_000_000 });
    expect(parseNaira(10_000_000).value).toBe(1_000_000_000);
    expect(parseNaira(10_000_001).error).toMatch(/at most ₦10,000,000/);
  });

  it('refuses blanks, zero, words and fractions of a kobo', () => {
    expect(parseNaira('').error).toBe('Cost is required');
    expect(parseNaira(0).error).toMatch(/more than zero/);
    expect(parseNaira('two thousand').error).toMatch(/not a naira amount/);
    expect(parseNaira(10.005).error).toMatch(/2 decimal places/);
  });
});

describe('parseStates', () => {
  it('treats blank and "All" as every state', () => {
    expect(parseStates('')).toEqual({ value: [] });
    expect(parseStates('All')).toEqual({ value: [] });
    expect(parseStates('nationwide')).toEqual({ value: [] });
  });

  it('fixes case and spacing to our spelling, and drops repeats', () => {
    expect(parseStates('lagos, akwa ibom;OGUN, Lagos')).toEqual({ value: ['Lagos', 'Akwa Ibom', 'Ogun'] });
  });

  it('reads Abuja as FCT', () => {
    expect(parseStates('Abuja')).toEqual({ value: ['FCT'] });
  });

  it('names every state it does not know', () => {
    expect(parseStates('Lagoss, Ogun, Atlantis').error).toMatch(/Lagoss, Atlantis/);
  });
});

describe('parseActive', () => {
  it('defaults to active and reads yes/no words', () => {
    expect(parseActive('')).toEqual({ value: true });
    expect(parseActive('No')).toEqual({ value: false });
    expect(parseActive(false)).toEqual({ value: false });
    expect(parseActive('maybe').error).toMatch(/Yes or No/);
  });
});

describe('parseSheet', () => {
  it('turns rows into what the API accepts, numbering rows as the sheet does', () => {
    const grid: Cell[][] = [
      [],
      HEADER,
      [null, 'Rice', '5kg bag', 'Grains', 8500, 'Lagos, Ogun', 'Yes'],
      [],
      [null, 'Rice', '10kg bag', 'Grains', '16,000', '', ''],
    ];
    const { sheetErrors, rows } = parseSheet(grid);
    expect(sheetErrors).toEqual([]);
    expect(rows.map((r) => r.rowNumber)).toEqual([3, 5]);
    expect(rows[1].row).toMatchObject({ description: '10kg bag', price: 1_600_000, availableStates: [], isActive: true });
    expect(catalogueImportSchema.safeParse({ rows: rows.map((r) => r.row) }).success).toBe(true);
  });

  it('accepts headings in any order and other wording', () => {
    const { rows } = parseSheet([['cost', 'CATEGORY', 'item name'], [1200, 'Drinks', 'Malt']]);
    expect(rows[0].row).toMatchObject({ name: 'Malt', category: 'Drinks', price: 120_000 });
  });

  it('reports every problem on a row, keeping the name for display', () => {
    const { rows } = parseSheet([HEADER, ['bad id', 'R', '', '', 'free', 'Lagoss', 'maybe']]);
    expect(rows[0].row).toBeNull();
    expect(rows[0].name).toBe('R');
    expect(rows[0].errors).toHaveLength(6);
  });

  it('refuses a sheet missing a required column', () => {
    expect(parseSheet([['Name', 'Category'], ['Rice', 'Grains']]).sheetErrors).toEqual(['The sheet has no "Cost (₦)" column']);
  });

  it('refuses an empty sheet, a sheet with only headings, and too many rows', () => {
    expect(parseSheet([]).sheetErrors).toEqual(['The sheet is empty']);
    expect(parseSheet([HEADER]).sheetErrors[0]).toMatch(/no item rows/);
    const many = Array.from({ length: CATALOGUE_IMPORT_MAX_ROWS + 1 }, (_, i) => [null, `Item ${i}`, '', 'Grains', 100]);
    expect(parseSheet([HEADER, ...many]).sheetErrors[0]).toMatch(/at most 1000/);
  });
});

describe('exportRow', () => {
  const item = { id: 'ckrice00000000000000000001', name: 'Rice', description: '5kg', category: 'Grains', price: 850_000, currency: 'NGN', availableStates: ['Lagos', 'FCT'], isActive: false };

  it('writes naira and readable states', () => {
    expect(exportRow(item)).toEqual(['ckrice00000000000000000001', 'Rice', '5kg', 'Grains', 8500, 'Lagos, FCT', 'No']);
  });

  it('leaves a legacy non-naira cost blank, so it cannot be re-imported as naira', () => {
    expect(exportRow({ ...item, currency: 'CAD' })[4]).toBeNull();
  });
});

describe('toCell', () => {
  it('flattens rich text, formulas and links', () => {
    expect(toCell({ richText: [{ text: 'Ri' }, { text: 'ce' }] })).toBe('Rice');
    expect(toCell({ formula: 'A1*2', result: 5000 } as never)).toBe(5000);
    expect(toCell({ text: 'Lagos', hyperlink: 'https://example.com' })).toBe('Lagos');
    expect(toCell(null)).toBeNull();
  });
});

// The first test pays for loading exceljs, which takes several seconds cold.
describe('workbook round trip', { timeout: 30_000 }, () => {
  const items = [
    { id: 'ckrice00000000000000000001', name: 'Rice', description: '5kg bag', category: 'Grains', price: 850_050, currency: 'NGN', availableStates: ['Lagos'], isActive: true },
    { id: 'ckroses0000000000000000001', name: 'Live roses', description: null, category: 'Flowers', price: 250_000_000, currency: 'NGN', availableStates: [], isActive: false },
  ];

  const asFile = async (blob: Blob, name: string) => new File([await blob.arrayBuffer()], name);

  it('reads its own export back to the same items', async () => {
    const blob = await buildCatalogueWorkbook(['Grains', 'Flowers'], items);
    const { sheetErrors, rows } = parseSheet(await readCatalogueFile(await asFile(blob, 'catalogue.xlsx')));
    expect(sheetErrors).toEqual([]);
    expect(rows.map((r) => r.row)).toEqual([
      { rowNumber: 2, id: items[0].id, name: 'Rice', description: '5kg bag', category: 'Grains', price: 850_050, availableStates: ['Lagos'], isActive: true },
      { rowNumber: 3, id: items[1].id, name: 'Live roses', description: undefined, category: 'Flowers', price: 250_000_000, availableStates: [], isActive: false },
    ]);
  });

  it('gives a template whose headings parse, with no rows yet', async () => {
    const blob = await buildCatalogueWorkbook(['Grains']);
    const grid = await readCatalogueFile(await asFile(blob, 'template.xlsx'));
    expect(parseSheet(grid).sheetErrors[0]).toMatch(/no item rows/);
  });

  it('refuses a file that is not .xlsx', async () => {
    await expect(readCatalogueFile(new File(['a,b'], 'items.csv'))).rejects.toThrow(/\.xlsx/);
  });
});
