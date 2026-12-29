/** Small, pure helpers for the Marketing page (tested). */

const DAY_MS = 24 * 60 * 60 * 1000;

/** An issue is keyed by its week's Monday; it sends on that Thursday. */
export function sendThursday(weekOf: string): Date {
  return new Date(new Date(`${weekOf}T00:00:00Z`).getTime() + 3 * DAY_MS);
}

/** Clicks as a share of sends, e.g. "12.5%". */
export function clickRate(stats: { sent: number; clicked: number }): string {
  if (stats.sent === 0) return '0%';
  const pct = (stats.clicked / stats.sent) * 100;
  return `${pct.toFixed(1).replace(/\.0$/, '')}%`;
}

interface PickerBundle {
  id: string;
  name: string;
  isActive: boolean;
  occasion?: { name: string; isActive: boolean } | null;
}

/**
 * The bundles the weekly email may hold: active, in an active occasion (the
 * API refuses anything else), filtered by name or occasion. Already-picked
 * bundles always stay listed, so a search never hides what is ticked.
 */
export function pickerBundles<T extends PickerBundle>(all: T[], search: string, picked: string[]): T[] {
  const q = search.trim().toLowerCase();
  return all.filter((b) => {
    if (!b.isActive || b.occasion?.isActive === false) return false;
    if (!q || picked.includes(b.id)) return true;
    return b.name.toLowerCase().includes(q) || (b.occasion?.name.toLowerCase().includes(q) ?? false);
  });
}
