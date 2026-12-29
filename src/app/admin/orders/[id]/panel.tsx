import type { LucideIcon } from 'lucide-react';

/** One bordered block on the order page, with a small heading (same look as the subscription page). */
export function Panel({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  /** A control on the right of the heading, e.g. "Assign partner". */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border p-4 space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-xs text-muted-foreground uppercase tracking-wide font-medium flex items-center gap-1.5">
          {Icon && <Icon className="h-3.5 w-3.5" />} {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A label / value row inside a panel. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}

/**
 * A border around an existing section that draws its own heading. Hidden when
 * the section renders nothing (they hide themselves when they do not apply),
 * or only an empty wrapper (a section whose every part was hidden).
 */
export function Block({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-lg border p-4 text-sm empty:hidden [&:has(>:only-child:empty)]:hidden">
      {children}
    </section>
  );
}
