'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Clamps a typed page number into 1..totalPages; null when it is not a number. */
export function clampPage(raw: string, totalPages: number): number | null {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(Math.max(n, 1), Math.max(totalPages, 1));
}

interface AdminPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  /** Plural noun for the count, e.g. "bundles". */
  noun: string;
  onPageChange: (page: number) => void;
}

/** Prev / next arrows plus a "go to page" box for jumping straight to a page. */
export function AdminPagination({ page, totalPages, total, noun, onPageChange }: AdminPaginationProps) {
  const [draft, setDraft] = useState(String(page));

  // Keep the box in step when the page changes from the arrows or a new search.
  useEffect(() => setDraft(String(page)), [page]);

  const jump = (e: FormEvent) => {
    e.preventDefault();
    const target = clampPage(draft, totalPages);
    if (target === null) {
      setDraft(String(page));
      return;
    }
    setDraft(String(target));
    if (target !== page) onPageChange(target);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Page {page} of {totalPages} ({total} {noun})
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <form onSubmit={jump} className="flex items-center gap-2">
          <label htmlFor="admin-page-jump" className="text-sm text-muted-foreground">
            Go to
          </label>
          <Input
            id="admin-page-jump"
            type="number"
            inputMode="numeric"
            min={1}
            max={totalPages}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="h-8 w-16 text-center"
          />
          <Button type="submit" variant="outline" size="sm">
            Go
          </Button>
        </form>
        <Button
          variant="outline"
          size="sm"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
