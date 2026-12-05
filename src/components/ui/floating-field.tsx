'use client';

import { forwardRef, useState } from 'react';
import { Eye, EyeOff, Info } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * A small ⓘ button whose note shows on hover, on keyboard focus, and on tap
 * (touch screens cannot hover). Escape or leaving the button closes it.
 * The note's id should also be the field's aria-describedby, so a screen
 * reader hears it when the field is focused, without opening anything.
 */
export function InfoTip({ id, text, label = 'More information' }: { id: string; text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        className="rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="h-4 w-4" />
      </button>
      <span
        id={id}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute bottom-full right-0 z-20 mb-2 w-56 rounded-md bg-foreground px-2.5 py-1.5 text-[11px] leading-snug text-background shadow-md',
          'invisible opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100',
          open && 'visible opacity-100',
        )}
      >
        {text}
      </span>
    </span>
  );
}

/** Under a field: the error if there is one, otherwise the note (a hint or a count). */
function FieldFooter({ id, error, note }: { id: string; error?: string; note?: React.ReactNode }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="text-xs text-destructive">
        {error}
      </p>
    );
  }
  if (!note) return null;
  return (
    <p id={`${id}-note`} className="text-xs text-muted-foreground">
      {note}
    </p>
  );
}

/** What a field's aria-describedby points at: the tooltip hint, then the error or the note. */
function describedBy(id: string, hint: unknown, error: unknown, note: unknown): string | undefined {
  const ids = [hint && `${id}-hint`, error ? `${id}-error` : note ? `${id}-note` : undefined];
  return ids.filter(Boolean).join(' ') || undefined;
}

/** The label inside the box: centred while empty, small at the top once focused or filled. */
const FLOATING_LABEL =
  'pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted-foreground transition-all duration-150 ' +
  'peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-medium ' +
  'peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-medium';

/** Same box for a field whose label always sits at the top (selects, dates). */
const FLOATED_LABEL = 'pointer-events-none absolute left-3 top-2 text-[11px] font-medium text-muted-foreground';

const FLOATING_BOX = 'peer h-12 rounded-lg px-3 pb-1.5 pt-5 text-sm sm:text-[13px] placeholder:text-transparent';

type FloatingInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'placeholder'> & {
  id: string;
  label: string;
  /** Shown in a tooltip behind an ⓘ icon, and read to screen readers with the field. */
  hint?: string;
  error?: string;
  /** A line under the field when there is no error. */
  note?: React.ReactNode;
  /** Extra control at the right edge (the password eye). */
  trailing?: React.ReactNode;
};

/**
 * An input whose label sits inside it (a floating label: never lost the way a
 * placeholder-only label is). Errors still show under the field.
 */
export const FloatingInput = forwardRef<HTMLInputElement, FloatingInputProps>(function FloatingInput(
  { id, label, hint, error, note, trailing, className, type, ...props },
  ref,
) {
  const hintId = hint ? `${id}-hint` : undefined;
  // A date input always shows its own dd/mm/yyyy, so its label never sits in the middle.
  const alwaysFloated = type === 'date';
  const controls = [hint && 'hint', trailing && 'trailing'].filter(Boolean).length;
  // The browser's own calendar icon sits at the right of a date input.
  const rightPad = alwaysFloated ? (controls ? 'pr-16' : 'pr-9') : controls === 2 ? 'pr-16' : controls === 1 ? 'pr-10' : '';

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          ref={ref}
          id={id}
          type={type}
          // A blank placeholder is what lets CSS tell an empty field (label centred) from a filled one.
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error, note)}
          className={cn(FLOATING_BOX, rightPad, error && 'border-destructive', className)}
          {...props}
        />
        <label htmlFor={id} className={alwaysFloated ? FLOATED_LABEL : FLOATING_LABEL}>
          {label}
        </label>
        {(hint || trailing) && (
          <div
            className={cn(
              'absolute top-1/2 flex -translate-y-1/2 items-center gap-2',
              alwaysFloated ? 'right-10' : 'right-3',
            )}
          >
            {hint && hintId && <InfoTip id={hintId} text={hint} label={`About ${label.toLowerCase()}`} />}
            {trailing}
          </div>
        )}
      </div>
      <FieldFooter id={id} error={error} note={note} />
    </div>
  );
});

type FloatingPasswordProps = Omit<FloatingInputProps, 'type' | 'trailing'>;

/** A floating-label password input with a show/hide toggle. */
export const FloatingPassword = forwardRef<HTMLInputElement, FloatingPasswordProps>(function FloatingPassword(
  props,
  ref,
) {
  const [shown, setShown] = useState(false);
  return (
    <FloatingInput
      ref={ref}
      type={shown ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          className="text-muted-foreground transition-colors hover:text-foreground"
          aria-label={shown ? 'Hide password' : 'Show password'}
        >
          {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
      {...props}
    />
  );
});

type FloatingSelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  id: string;
  label: React.ReactNode;
  error?: string;
  /** A line under the field when there is no error. */
  note?: React.ReactNode;
};

/** A native select in the same box, its label always at the top. */
export const FloatingSelect = forwardRef<HTMLSelectElement, FloatingSelectProps>(function FloatingSelect(
  { id, label, error, note, className, children, ...props },
  ref,
) {
  return (
    <div className="space-y-1">
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, undefined, error, note)}
          className={cn(
            'flex h-12 w-full rounded-lg border border-input bg-background px-2.5 pb-1.5 pt-5 text-sm ring-offset-background sm:text-[13px]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            error && 'border-destructive',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <label htmlFor={id} className={FLOATED_LABEL}>
          {label}
        </label>
      </div>
      <FieldFooter id={id} error={error} note={note} />
    </div>
  );
});

/** The textarea's label: in the first line while empty, small at the top once focused or filled. */
const FLOATING_AREA_LABEL =
  'pointer-events-none absolute left-3 top-3.5 text-[13px] text-muted-foreground transition-all duration-150 ' +
  'peer-focus:top-2 peer-focus:text-[11px] peer-focus:font-medium ' +
  'peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-medium';

type FloatingTextareaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'placeholder'> & {
  id: string;
  label: string;
  error?: string;
  /** A line under the field when there is no error (a hint or a character count). */
  note?: React.ReactNode;
};

/** A textarea in the same floating-label style as FloatingInput. */
export const FloatingTextarea = forwardRef<HTMLTextAreaElement, FloatingTextareaProps>(function FloatingTextarea(
  { id, label, error, note, className, rows = 4, ...props },
  ref,
) {
  return (
    <div className="space-y-1">
      <div className="relative">
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, undefined, error, note)}
          className={cn(
            'peer flex w-full resize-y rounded-lg border border-input bg-background px-3 pb-2 pt-6 text-sm ring-offset-background placeholder:text-transparent sm:text-[13px]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
            error && 'border-destructive',
            className,
          )}
          {...props}
        />
        <label htmlFor={id} className={FLOATING_AREA_LABEL}>
          {label}
        </label>
      </div>
      <FieldFooter id={id} error={error} note={note} />
    </div>
  );
});
