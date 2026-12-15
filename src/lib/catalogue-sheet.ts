import {
  CATALOGUE_IMPORT_MAX_ROWS,
  CATALOGUE_ITEM_COST_MAX,
  CATALOGUE_ITEM_DESCRIPTION_MAX,
  CATALOGUE_ITEM_NAME_MAX,
  CATALOGUE_ITEM_STATES_MAX,
  ITEM_CATEGORY_NAME_MAX,
  NIGERIAN_STATES,
  catalogueImportRowSchema,
  formatMoney,
  type CatalogueImportRow,
  type NigerianState,
} from '@luvngift/shared';

/**
 * The catalogue spreadsheet: its columns, and how a sheet's cells become the
 * rows the API takes (`catalogueImportRowSchema`). Pure: the workbook itself
 * is read and written in catalogue-workbook.ts. Every limit comes from
 * @luvngift/shared, and catalogue-sheet.test checks that parsed rows pass the
 * shared schema, so the sheet never accepts what the API then refuses.
 */

export type Cell = string | number | boolean | Date | null | undefined;

export type ColumnKey = 'id' | 'name' | 'description' | 'category' | 'cost' | 'states' | 'active';

export interface SheetColumn {
  key: ColumnKey;
  header: string;
  /** Other headings accepted for this column, compared without case, spaces or symbols. */
  aliases: string[];
  required: boolean;
  width: number;
  help: string;
}

export const SHEET_COLUMNS: SheetColumn[] = [
  {
    key: 'id', header: 'ID', aliases: [], required: false, width: 28,
    help: 'Leave blank for a new item. "Download current catalogue" fills it in: keep it to update that item, including a change of name or description.',
  },
  {
    key: 'name', header: 'Name', aliases: ['item', 'itemname'], required: true, width: 30,
    help: `Required. What customers see, e.g. "Rice". 2 to ${CATALOGUE_ITEM_NAME_MAX} characters.`,
  },
  {
    key: 'description', header: 'Description', aliases: [], required: false, width: 36,
    help: `Optional. The size of ONE unit, which tells items with the same name apart, e.g. "5kg bag" and "10kg bag", or "125g tin". Never a count like "3 × 125g tins": a bundle sets how many. Up to ${CATALOGUE_ITEM_DESCRIPTION_MAX} characters.`,
  },
  {
    key: 'category', header: 'Category', aliases: [], required: true, width: 22,
    help: 'Required. Pick one from the list (the Categories tab). A missing category is added under Catalogue → Categories first.',
  },
  {
    key: 'cost', header: 'Cost (₦)', aliases: ['cost', 'costngn', 'costn', 'costnaira'], required: true, width: 14,
    help: `Required. What ONE unit costs us to buy in Nigeria, in naira, e.g. 2500 or 2500.50. Up to ${formatMoney(CATALOGUE_ITEM_COST_MAX, 'NGN')}. Customers never see it.`,
  },
  {
    key: 'states', header: 'Available states', aliases: ['states'], required: false, width: 36,
    help: 'Optional. Separate with commas, spelled as on the States tab, e.g. "Lagos, Ogun, FCT". Blank (or "All") means every state.',
  },
  {
    key: 'active', header: 'Active', aliases: [], required: false, width: 10,
    help: 'Optional. Yes or No. Blank means Yes. No hides the item from boxes and bundle editing.',
  },
];

export const ITEMS_SHEET = 'Items';

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

const HEADER_KEYS = new Map<string, ColumnKey>(
  SHEET_COLUMNS.flatMap((c) => [squash(c.header), ...c.aliases].map((h) => [h, c.key] as const)),
);

export function cellText(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  return String(cell).trim();
}

// ─── One cell at a time ──────────────────────────────────────────────────────

type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/** Naira typed as a number or text ("₦2,500.50", "2500"), to kobo. */
export function parseNaira(cell: Cell): Parsed<number> {
  let naira: number;
  if (typeof cell === 'number') {
    naira = cell;
  } else {
    const text = cellText(cell).replace(/₦|ngn|naira|,|\s/gi, '').replace(/^n(?=\d)/i, '');
    if (text === '') return { error: 'Cost is required' };
    if (!/^\d+(\.\d+)?$/.test(text)) return { error: `Cost "${cellText(cell)}" is not a naira amount, e.g. 2500 or 2500.50` };
    naira = Number(text);
  }
  const kobo = Math.round(naira * 100);
  if (!Number.isFinite(naira) || Math.abs(naira * 100 - kobo) > 1e-6) {
    return { error: 'Cost can have at most 2 decimal places' };
  }
  if (kobo <= 0) return { error: 'Cost must be more than zero' };
  if (kobo > CATALOGUE_ITEM_COST_MAX) return { error: `Cost can be at most ${formatMoney(CATALOGUE_ITEM_COST_MAX, 'NGN')}` };
  return { value: kobo };
}

const STATE_ALIASES: Record<string, string> = {
  abuja: 'FCT',
  fctabuja: 'FCT',
  federalcapitalterritory: 'FCT',
};

const STATES_BY_KEY = new Map<string, string>([
  ...NIGERIAN_STATES.map((s) => [squash(s), s] as [string, string]),
  ...Object.entries(STATE_ALIASES),
]);

/** Our spelling of a state typed loosely ("lagos", "Akwa-Ibom", "Abuja"), or null. */
export function canonicalState(name: string): NigerianState | null {
  return (STATES_BY_KEY.get(squash(name)) as NigerianState | undefined) ?? null;
}

const EVERYWHERE = new Set(['all', 'allstates', 'nationwide', 'everywhere']);

/** A comma-separated list of states. Blank or "All" = every state (an empty list). */
export function parseStates(cell: Cell): Parsed<string[]> {
  const text = cellText(cell);
  if (text === '' || EVERYWHERE.has(squash(text))) return { value: [] };
  const names = text.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  const unknown = names.filter((n) => !canonicalState(n));
  if (unknown.length > 0) {
    return { error: `Not a Nigerian state as we spell it: ${unknown.join(', ')}. Use the spelling on the States tab.` };
  }
  const states = [...new Set(names.map((n) => canonicalState(n)!))];
  if (states.length > CATALOGUE_ITEM_STATES_MAX) return { error: `List at most ${CATALOGUE_ITEM_STATES_MAX} states` };
  return { value: states };
}

const YES = new Set(['yes', 'y', 'true', '1', 'active']);
const NO = new Set(['no', 'n', 'false', '0', 'inactive']);

export function parseActive(cell: Cell): Parsed<boolean> {
  if (typeof cell === 'boolean') return { value: cell };
  const text = squash(cellText(cell));
  if (text === '' || YES.has(text)) return { value: true };
  if (NO.has(text)) return { value: false };
  return { error: `Active must be Yes or No, not "${cellText(cell)}"` };
}

function parseText(cell: Cell, label: string, min: number, max: number): Parsed<string> {
  const text = cellText(cell).replace(/\s+/g, ' ');
  if (min > 0 && text === '') return { error: `${label} is required` };
  if (text.length > 0 && text.length < min) return { error: `${label} must be at least ${min} characters` };
  if (text.length > max) return { error: `${label} must be at most ${max} characters` };
  return { value: text };
}

function parseId(cell: Cell): Parsed<string | undefined> {
  const text = cellText(cell);
  if (text === '') return { value: undefined };
  if (!catalogueImportRowSchema.shape.id.safeParse(text).success) {
    return { error: `ID "${text}" is not one this catalogue gave out. Leave it blank for a new item.` };
  }
  return { value: text };
}

// ─── Rows and sheets ─────────────────────────────────────────────────────────

export interface ParsedRow {
  rowNumber: number;
  /** For display, even when the row has problems. */
  name: string;
  row: CatalogueImportRow | null;
  errors: string[];
}

export function parseRow(cells: Partial<Record<ColumnKey, Cell>>, rowNumber: number): ParsedRow {
  const fields = {
    id: parseId(cells.id),
    name: parseText(cells.name, 'Name', 2, CATALOGUE_ITEM_NAME_MAX),
    description: parseText(cells.description, 'Description', 0, CATALOGUE_ITEM_DESCRIPTION_MAX),
    category: parseText(cells.category, 'Category', 1, ITEM_CATEGORY_NAME_MAX),
    price: parseNaira(cells.cost),
    availableStates: parseStates(cells.states),
    isActive: parseActive(cells.active),
  };
  const errors = Object.values(fields).flatMap((f) => (f.error ? [f.error] : []));
  const name = cellText(cells.name);
  if (errors.length > 0) return { rowNumber, name, row: null, errors };
  const candidate = {
    rowNumber,
    id: fields.id.value,
    name: fields.name.value!,
    description: fields.description.value || undefined,
    category: fields.category.value!,
    price: fields.price.value!,
    availableStates: fields.availableStates.value!,
    isActive: fields.isActive.value!,
  };
  const checked = catalogueImportRowSchema.safeParse(candidate);
  if (!checked.success) return { rowNumber, name, row: null, errors: checked.error.errors.map((e) => e.message) };
  return { rowNumber, name, row: checked.data, errors: [] };
}

export interface ParsedSheet {
  /** Problems with the sheet as a whole: missing columns, too many rows. */
  sheetErrors: string[];
  rows: ParsedRow[];
}

const isBlankRow = (cells: Cell[] | undefined) => !cells || cells.every((c) => cellText(c) === '');

/** Which column holds which field, from the heading row. */
function readHeader(header: Cell[]): { columns: Map<number, ColumnKey>; errors: string[] } {
  const columns = new Map<number, ColumnKey>();
  const errors: string[] = [];
  header.forEach((cell, index) => {
    const key = HEADER_KEYS.get(squash(cellText(cell)));
    if (!key) return;
    if ([...columns.values()].includes(key)) errors.push(`The "${cellText(cell)}" column appears twice`);
    else columns.set(index, key);
  });
  const found = new Set(columns.values());
  for (const col of SHEET_COLUMNS) {
    if (col.required && !found.has(col.key)) errors.push(`The sheet has no "${col.header}" column`);
  }
  return { columns, errors };
}

/**
 * A sheet's cells, row 1 first (`grid[0]` is spreadsheet row 1). The first
 * row with anything in it is the heading row; blank rows are skipped.
 */
export function parseSheet(grid: Cell[][]): ParsedSheet {
  const headerIndex = grid.findIndex((cells) => !isBlankRow(cells));
  if (headerIndex === -1) return { sheetErrors: ['The sheet is empty'], rows: [] };
  const { columns, errors } = readHeader(grid[headerIndex]);
  if (errors.length > 0) return { sheetErrors: errors, rows: [] };
  const rows: ParsedRow[] = [];
  for (let i = headerIndex + 1; i < grid.length; i++) {
    if (isBlankRow(grid[i])) continue;
    const cells: Partial<Record<ColumnKey, Cell>> = {};
    columns.forEach((key, index) => (cells[key] = grid[i][index]));
    rows.push(parseRow(cells, i + 1));
  }
  if (rows.length === 0) return { sheetErrors: ['The sheet has no item rows under its headings'], rows };
  if (rows.length > CATALOGUE_IMPORT_MAX_ROWS) {
    return { sheetErrors: [`The sheet has ${rows.length} rows; import at most ${CATALOGUE_IMPORT_MAX_ROWS} at a time`], rows: [] };
  }
  return { sheetErrors: [], rows };
}

// ─── Export ──────────────────────────────────────────────────────────────────

export interface ExportItem {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  price: number;
  currency?: string;
  availableStates: string[];
  isActive: boolean;
}

/**
 * One item as a sheet row, in SHEET_COLUMNS order. A legacy cost in another
 * currency is left blank: exported as naira, a re-import would save CA$12 as
 * ₦12. Admin must enter the naira cost, as in the edit form.
 */
export function exportRow(item: ExportItem): Cell[] {
  const legacy = (item.currency ?? 'NGN') !== 'NGN';
  return [
    item.id,
    item.name,
    item.description ?? '',
    item.category,
    legacy ? null : item.price / 100,
    item.availableStates.join(', '),
    item.isActive ? 'Yes' : 'No',
  ];
}
