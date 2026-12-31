/**
 * `<input type="datetime-local">` speaks the admin's local wall-clock time with
 * no zone ("2026-11-27T00:00"); the API speaks ISO instants. These convert
 * between them in the browser's own time zone.
 */

/** "2026-11-27T00:00" (local) → ISO instant. Empty or unreadable → ''. */
export function fromLocalInput(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

/** ISO instant → "2026-11-27T00:00" in local time, for the input's value. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "27 Nov, 00:00", in local time, for the list. */
export function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
