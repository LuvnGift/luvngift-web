'use client';

import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { CATALOGUE_IMPORT_MAX_ROWS, type CatalogueImportAction, type CatalogueImportRow } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useImportCatalogue } from '@/hooks/use-admin';
import { parseSheet, type ExportItem, type ParsedRow } from '@/lib/catalogue-sheet';
import { LOAD_FAILED_MESSAGE, buildCatalogueWorkbook, downloadBlob, readCatalogueFile } from '@/lib/catalogue-workbook';

/**
 * Admin → Catalogue → Import from Excel. Choose a file, read it in the browser,
 * preview what each row will do (the API decides: nothing is written), then
 * apply, which writes every row or none.
 */

type RowAction = CatalogueImportAction | 'unchecked';

interface ReviewRow {
  rowNumber: number;
  name: string;
  action: RowAction;
  changes: string[];
  errors: string[];
  warnings: string[];
}

interface Review {
  fileName: string;
  sheetErrors: string[];
  serverError: string | null;
  rows: ReviewRow[];
  validRows: CatalogueImportRow[];
}

type Phase =
  | { kind: 'choose'; error: string | null }
  | { kind: 'working'; label: string }
  | { kind: 'review'; review: Review }
  | { kind: 'done'; added: number; updated: number; unchanged: number };

const apiMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ??
  (err instanceof Error ? err.message : fallback);

const ACTION_STYLE: Record<RowAction, { label: string; className: string }> = {
  create: { label: 'New', className: 'bg-green-100 text-green-800' },
  update: { label: 'Update', className: 'bg-blue-100 text-blue-800' },
  unchanged: { label: 'No change', className: 'bg-gray-100 text-gray-700' },
  error: { label: 'Problem', className: 'bg-red-100 text-red-800' },
  unchecked: { label: 'Not checked', className: 'bg-amber-100 text-amber-800' },
};

function mergeRows(parsed: ParsedRow[], server: Map<number, ReviewRow>): ReviewRow[] {
  return parsed.map((p) => {
    if (p.errors.length > 0) {
      return { rowNumber: p.rowNumber, name: p.name, action: 'error', changes: [], errors: p.errors, warnings: [] };
    }
    return server.get(p.rowNumber) ?? { rowNumber: p.rowNumber, name: p.name, action: 'unchecked', changes: [], errors: [], warnings: [] };
  });
}

const countOf = (rows: ReviewRow[], action: RowAction) => rows.filter((r) => r.action === action).length;

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryNames: string[];
  items: ExportItem[];
}

export function ImportDialog({ open, onOpenChange, categoryNames, items }: ImportDialogProps) {
  const [phase, setPhase] = useState<Phase>({ kind: 'choose', error: null });
  const importCatalogue = useImportCatalogue();

  const close = (next: boolean) => {
    if (phase.kind === 'working') return;
    onOpenChange(next);
    if (!next) setPhase({ kind: 'choose', error: null });
  };

  const preview = async (fileName: string, parsed: ParsedRow[], sheetErrors: string[]) => {
    const validRows = parsed.flatMap((p) => (p.row ? [p.row] : []));
    let serverError: string | null = null;
    const server = new Map<number, ReviewRow>();
    if (sheetErrors.length === 0 && validRows.length > 0) {
      try {
        const report = await importCatalogue.mutateAsync({ rows: validRows, dryRun: true });
        report.rows.forEach((r) => server.set(r.rowNumber, r));
      } catch (err) {
        serverError = apiMessage(err, 'The preview failed. Try again.');
      }
    }
    setPhase({ kind: 'review', review: { fileName, sheetErrors, serverError, rows: mergeRows(parsed, server), validRows } });
  };

  const onFile = async (file: File) => {
    setPhase({ kind: 'working', label: `Reading ${file.name}…` });
    try {
      const { sheetErrors, rows } = parseSheet(await readCatalogueFile(file));
      setPhase({ kind: 'working', label: 'Checking every row against the catalogue…' });
      await preview(file.name, rows, sheetErrors);
    } catch (err) {
      setPhase({ kind: 'choose', error: apiMessage(err, 'That file could not be read.') });
    }
  };

  const apply = async (review: Review) => {
    setPhase({ kind: 'working', label: 'Saving…' });
    try {
      const report = await importCatalogue.mutateAsync({ rows: review.validRows, dryRun: false });
      setPhase({ kind: 'done', added: report.summary.create, updated: report.summary.update, unchanged: report.summary.unchanged });
    } catch (err) {
      // Something changed since the preview (or a row was refused): show it fresh.
      setPhase({ kind: 'review', review: { ...review, serverError: `${apiMessage(err, 'Saving failed.')} Nothing was saved.` } });
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import catalogue from Excel</DialogTitle>
        </DialogHeader>
        {phase.kind === 'choose' && (
          <ChooseStep error={phase.error} categoryNames={categoryNames} items={items} onFile={onFile} />
        )}
        {phase.kind === 'working' && (
          <div className="flex items-center gap-3 py-10 justify-center text-sm text-muted-foreground">
            <Spinner size="md" /> {phase.label}
          </div>
        )}
        {phase.kind === 'review' && (
          <ReviewStep
            review={phase.review}
            onApply={() => apply(phase.review)}
            onBack={() => setPhase({ kind: 'choose', error: null })}
          />
        )}
        {phase.kind === 'done' && <DoneStep {...phase} onClose={() => close(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function ChooseStep({
  error,
  categoryNames,
  items,
  onFile,
}: {
  error: string | null;
  categoryNames: string[];
  items: ExportItem[];
  onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const download = async (withItems: boolean) => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const blob = await buildCatalogueWorkbook(categoryNames, withItems ? items : []);
      const date = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, withItems ? `luvngift-catalogue-${date}.xlsx` : 'luvngift-catalogue-template.xlsx');
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'The download failed. Try again.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5 text-sm">
      <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
        <li>Download the template, or the current catalogue to change items in bulk.</li>
        <li>Fill it in. The &ldquo;How to fill&rdquo; tab explains each column.</li>
        <li>Upload it here. You see what every row will do before anything is saved.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => download(false)} disabled={downloading}>
          <FileSpreadsheet className="h-4 w-4 mr-1" /> Download template
        </Button>
        <Button variant="outline" onClick={() => download(true)} disabled={downloading || items.length === 0}>
          <Download className="h-4 w-4 mr-1" /> Download current catalogue ({items.length})
        </Button>
      </div>
      {categoryNames.length === 0 && (
        <p className="text-amber-800 bg-amber-50 rounded-md p-3">
          There are no categories yet. Every item needs one: add them under Categories first.
        </p>
      )}
      <div className="rounded-lg border border-dashed p-6 text-center space-y-2">
        <p className="font-medium">Upload a filled-in sheet (.xlsx)</p>
        <p className="text-xs text-muted-foreground">Up to {CATALOGUE_IMPORT_MAX_ROWS} rows. Nothing is deleted: items not in the sheet are left alone.</p>
        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onFile(file);
          }}
        />
        <Button onClick={() => input.current?.click()}>
          <Upload className="h-4 w-4 mr-1" /> Choose file
        </Button>
      </div>
      {[downloadError, error].filter(Boolean).map((message) => (
        <div key={message} className="text-red-700 bg-red-50 rounded-md p-3 flex items-start justify-between gap-3">
          <p>{message}</p>
          {message === LOAD_FAILED_MESSAGE && (
            <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload page</Button>
          )}
        </div>
      ))}
    </div>
  );
}

function ReviewStep({ review, onApply, onBack }: { review: Review; onApply: () => void; onBack: () => void }) {
  const { rows, sheetErrors, serverError } = review;
  const problems = countOf(rows, 'error') + countOf(rows, 'unchecked');
  const writes = countOf(rows, 'create') + countOf(rows, 'update');
  const [onlyFlagged, setOnlyFlagged] = useState(problems > 0);
  const shown = onlyFlagged ? rows.filter((r) => r.errors.length > 0 || r.warnings.length > 0 || r.action === 'unchecked') : rows;
  const blocked = sheetErrors.length > 0 || serverError !== null || problems > 0;

  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground">{review.fileName}</span>: nothing has been saved yet.
      </p>
      {sheetErrors.length > 0 && <Banner lines={sheetErrors} />}
      {serverError && <Banner lines={[serverError]} />}
      {sheetErrors.length === 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {(['create', 'update', 'unchanged', 'error'] as const).map((a) => (
              <span key={a} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ACTION_STYLE[a].className}`}>
                {ACTION_STYLE[a].label}: {countOf(rows, a)}
              </span>
            ))}
          </div>
          {problems > 0 && (
            <Banner lines={[`Fix the ${problems} row${problems === 1 ? '' : 's'} marked Problem in the sheet, then upload it again. Nothing is saved until every row is clean.`]} />
          )}
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} />
            Only rows with problems or warnings
          </label>
          <ul className="space-y-2 max-h-[45vh] overflow-y-auto">
            {shown.map((row) => <RowItem key={row.rowNumber} row={row} />)}
            {shown.length === 0 && <li className="text-muted-foreground text-xs">No rows to show.</li>}
          </ul>
        </>
      )}
      <div className="flex gap-2 pt-2">
        <Button onClick={onApply} disabled={blocked || writes === 0}>
          {writes === 0 && !blocked ? 'Nothing to change' : `Save ${writes} item${writes === 1 ? '' : 's'}`}
        </Button>
        <Button variant="ghost" onClick={onBack}>Choose another file</Button>
      </div>
    </div>
  );
}

function RowItem({ row }: { row: ReviewRow }) {
  const style = ACTION_STYLE[row.action];
  return (
    <li className="rounded-md border p-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground w-14">Row {row.rowNumber}</span>
        <span className="font-medium">{row.name || '(no name)'}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${style.className}`}>{style.label}</span>
        {row.changes.length > 0 && <span className="text-xs text-muted-foreground">{row.changes.join(', ')}</span>}
      </div>
      {row.errors.map((e) => <p key={e} className="text-xs text-red-700 mt-1">{e}</p>)}
      {row.warnings.map((w) => (
        <p key={w} className="text-xs text-amber-800 mt-1 flex gap-1"><AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />{w}</p>
      ))}
    </li>
  );
}

function Banner({ lines }: { lines: string[] }) {
  return (
    <div className="rounded-md p-3 space-y-1 text-red-800 bg-red-50">
      {lines.map((l) => <p key={l}>{l}</p>)}
    </div>
  );
}

function DoneStep({ added, updated, unchanged, onClose }: { added: number; updated: number; unchanged: number; onClose: () => void }) {
  return (
    <div className="space-y-4 text-sm text-center py-6">
      <CheckCircle2 className="h-10 w-10 text-green-600 mx-auto" />
      <p className="font-medium">Catalogue updated</p>
      <p className="text-muted-foreground">
        {added} added · {updated} updated · {unchanged} unchanged. Published bundle and plan prices
        are unchanged until you republish them.
      </p>
      <Button onClick={onClose}>Done</Button>
    </div>
  );
}
