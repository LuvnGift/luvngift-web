import type { CellValue, Workbook, Worksheet } from 'exceljs';
import { CATALOGUE_IMPORT_MAX_ROWS, NIGERIAN_STATES } from '@luvngift/shared';
import { ITEMS_SHEET, SHEET_COLUMNS, exportRow, type Cell, type ExportItem } from './catalogue-sheet';

/**
 * Reading and writing the catalogue workbook (.xlsx) in the browser. exceljs
 * is loaded only when admin imports or downloads, so it never reaches a
 * customer's bundle. What the cells mean lives in catalogue-sheet.ts.
 *
 * Known advisories (accepted 2026-12-10): `pnpm audit` flags exceljs's Node
 * streaming dependencies (unzipper, archiver → brace-expansion, uuid). None is
 * in the browser build (`dist/exceljs.min.js`) this file loads, so none is
 * reachable. Keep exceljs client-only and imported from this file alone, and
 * re-check reachability on any exceljs upgrade (security.md → Dependencies).
 */

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** A catalogue of 1,000 rows is well under 1MB; anything near this is not one. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const LOAD_FAILED_MESSAGE =
  'The spreadsheet tool could not be loaded. Check your connection, reload the page and try again.';

/**
 * exceljs is its own chunk, fetched on first use. A dropped connection, or a
 * redeploy since the page loaded (the old chunk is gone), fails that fetch.
 * Webpack forgets a failed chunk, so one retry can succeed; after that admin
 * gets a message instead of an unhandled ChunkLoadError.
 */
async function loadExcel() {
  try {
    return await import('exceljs');
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      return await import('exceljs');
    } catch {
      throw new Error(LOAD_FAILED_MESSAGE);
    }
  }
}

async function newWorkbook(): Promise<Workbook> {
  const mod = await loadExcel();
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;
  return new ExcelJS.Workbook();
}

/** A cell's value as the parser expects it: rich text joined, a formula's result. */
export function toCell(value: CellValue): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || value instanceof Date) return value as Cell;
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  if ('formula' in value || 'sharedFormula' in value) {
    return toCell((value as { result?: CellValue }).result ?? null);
  }
  if ('text' in value) return String(value.text);
  return null;
}

function sheetGrid(sheet: Worksheet): Cell[][] {
  const grid: Cell[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: Cell[] = [];
    for (let col = 1; col <= row.cellCount; col++) cells.push(toCell(row.getCell(col).value));
    grid[rowNumber - 1] = cells;
  });
  return Array.from(grid, (cells) => cells ?? []);
}

/** The Items sheet's cells (or the first sheet's, for a file not made from our template). */
export async function readCatalogueFile(file: File): Promise<Cell[][]> {
  if (!/\.xlsx$/i.test(file.name)) {
    throw new Error('Choose an Excel workbook (.xlsx). In Excel or Google Sheets, save or download it as .xlsx.');
  }
  if (file.size > MAX_FILE_BYTES) throw new Error('That file is too large to be a catalogue sheet (over 5MB).');
  const workbook = await newWorkbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error('That file could not be read as an Excel workbook. Save it as .xlsx and try again.');
  }
  const sheet = workbook.getWorksheet(ITEMS_SHEET) ?? workbook.worksheets[0];
  if (!sheet) throw new Error('That workbook has no sheets.');
  return sheetGrid(sheet);
}

function listSheet(workbook: Workbook, name: string, heading: string, values: readonly string[]) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = [{ header: heading, key: 'value', width: 28 }];
  sheet.getRow(1).font = { bold: true };
  values.forEach((value) => sheet.addRow([value]));
}

function helpSheet(workbook: Workbook) {
  const sheet = workbook.addWorksheet('How to fill');
  sheet.columns = [{ header: 'Column', width: 20 }, { header: 'What to put in it', width: 110 }];
  sheet.getRow(1).font = { bold: true };
  SHEET_COLUMNS.forEach((col) => sheet.addRow([col.header, col.help]));
  sheet.addRow([]);
  sheet.addRow(['Matching', 'A row with an ID updates that item. Without one, a row updates the item with the same name AND description (capitals and spaces ignored), or adds a new item.']);
  sheet.addRow(['Nothing is deleted', 'Items left out of the sheet stay as they are. To retire an item, set Active to No.']);
  sheet.addRow(['Prices', 'A new cost does not change any published bundle or plan price. Republish them when you are ready; the daily margin check flags any that fall short.']);
  sheet.addRow(['Blank costs', 'In a downloaded catalogue, an item still costed in another currency has a blank cost. Enter its naira cost before importing.']);
  sheet.addRow(['Size', `Up to ${CATALOGUE_IMPORT_MAX_ROWS} rows per file.`]);
  sheet.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
}

/** Dropdowns for Category and Active on every row admin may fill. */
function addDropdowns(sheet: Worksheet, lastRow: number, categoryCount: number) {
  const categoryCol = SHEET_COLUMNS.findIndex((c) => c.key === 'category') + 1;
  const activeCol = SHEET_COLUMNS.findIndex((c) => c.key === 'active') + 1;
  for (let r = 2; r <= lastRow; r++) {
    const row = sheet.getRow(r);
    if (categoryCount > 0) {
      row.getCell(categoryCol).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`Categories!$A$2:$A$${categoryCount + 1}`],
        showErrorMessage: true,
        errorTitle: 'Unknown category',
        error: 'Pick a category from the list. Add a new one under Catalogue → Categories first.',
      };
    }
    row.getCell(activeCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Yes,No"'] };
  }
}

function itemsSheet(workbook: Workbook, items: ExportItem[], categoryCount: number) {
  const sheet = workbook.addWorksheet(ITEMS_SHEET, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = SHEET_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  sheet.getRow(1).font = { bold: true };
  items.forEach((item) => sheet.addRow(exportRow(item)));
  sheet.getColumn(SHEET_COLUMNS.findIndex((c) => c.key === 'cost') + 1).numFmt = '#,##0.00';
  addDropdowns(sheet, Math.max(items.length, CATALOGUE_IMPORT_MAX_ROWS) + 1, categoryCount);
}

/** The template (no items) or the current catalogue, ready to fill and import. */
export async function buildCatalogueWorkbook(categoryNames: string[], items: ExportItem[] = []): Promise<Blob> {
  const workbook = await newWorkbook();
  workbook.creator = 'Luvngift';
  itemsSheet(workbook, items, categoryNames.length);
  listSheet(workbook, 'Categories', 'Category', categoryNames);
  listSheet(workbook, 'States', 'State', NIGERIAN_STATES);
  helpSheet(workbook);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: XLSX_TYPE });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
