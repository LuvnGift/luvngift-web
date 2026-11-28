'use client';

import { forwardRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, EyeOff, Gift, Info } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/**
 * Each auth page has its own photo and line of copy in the side panel.
 * Photos live in public/images: portrait (about 4:5, 1000×1250 or larger),
 * subject centred, since they are cropped to fit. A page whose photo is not
 * there yet shows DEFAULT_IMAGE; if that is missing too, a branded fallback.
 */
const DEFAULT_IMAGE = '/images/auth-register.jpg';

const PANELS = {
  register: {
    image: '/images/auth-register.jpg',
    heading: ['Make every moment', 'feel closer.'],
    body: 'A thoughtful way to celebrate the people you love.',
  },
  login: {
    image: '/images/auth-login.jpg',
    heading: ['Someone back home', 'is thinking of you.'],
    body: 'Sign in and send them something to smile about.',
  },
  password: {
    image: '/images/auth-password.jpg',
    heading: ['Back in', 'a moment.'],
    body: 'Reset your password and pick up where you left off.',
  },
  secure: {
    image: '/images/auth-secure.jpg',
    heading: ['Your account,', 'kept safe.'],
    body: 'A quick check keeps your account and your orders secure.',
  },
  location: {
    // Comes straight after signing up, so it carries the sign-up photo on.
    image: '/images/auth-register.jpg',
    heading: ['Almost', 'there.'],
    body: 'Tell us where you are. We look after the rest in Nigeria.',
  },
} as const;

export type AuthPanel = keyof typeof PANELS;

/** Shared input sizing for the sign-in and sign-up forms. */
export const AUTH_INPUT = 'h-11 rounded-lg text-sm sm:text-[13px]';

/** Full-width primary button used by both forms. */
export const AUTH_PRIMARY_BUTTON =
  'flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60';

/** Full-width outlined button, the secondary action on auth pages. */
export const AUTH_SECONDARY_BUTTON =
  'flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-input bg-background text-sm font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60';

/** For a page with one short form: a narrower card, the form centred in its column. */
export const AUTH_NARROW = {
  className: 'max-w-5xl',
  formClassName: 'mx-auto max-w-md lg:self-center',
} as const;

/** A round tinted icon above a short page's content. */
export function AuthIcon({ children, tone = 'primary' }: { children: React.ReactNode; tone?: 'primary' | 'success' | 'error' }) {
  const tones = {
    primary: 'bg-primary/10 text-primary',
    success: 'bg-green-100 text-green-700',
    error: 'bg-destructive/10 text-destructive',
  };
  return (
    <div className={cn('mx-auto flex h-14 w-14 items-center justify-center rounded-full', tones[tone])} aria-hidden="true">
      {children}
    </div>
  );
}

/**
 * The card every auth page sits in: a large title, the form on the left and,
 * on large screens, a photo with one line of brand copy on the right.
 */
export function AuthCard({
  title,
  subtitle,
  children,
  className,
  formClassName,
  panel,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  className?: string;
  /** Narrows a short form (sign in) so its inputs do not stretch. */
  formClassName?: string;
  /** Which photo and copy the side panel shows. */
  panel: AuthPanel;
}) {
  return (
    <div
      className={cn(
        // Kept compact on purpose: on a 1366×768 laptop the whole sign-up form,
        // down to Continue with Google, should be visible without scrolling.
        'relative w-full max-w-6xl rounded-2xl border bg-card px-5 py-7 shadow-sm sm:px-10 sm:py-8 lg:px-14',
        className,
      )}
    >
      {/* Large screens: the logo in the card's corner (the layout shows it above on smaller ones). */}
      <Link href="/" className="absolute left-6 top-5 hidden lg:block" aria-label="Luvngift home">
        <Image src="/images/luvngift.png" alt="Luvngift" width={40} height={40} className="object-contain" />
      </Link>

      <header className="mb-5 text-center sm:mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)] lg:gap-10">
        <div className={cn('w-full', formClassName)}>{children}</div>
        <SidePanel panel={panel} />
      </div>
    </div>
  );
}

/** Decorative: a photo and one line of brand copy, beside the form on large screens. */
function SidePanel({ panel }: { panel: AuthPanel }) {
  const { image, heading, body } = PANELS[panel];
  // The page's own photo, then the default, then the drawn fallback.
  const candidates = image === DEFAULT_IMAGE ? [image] : [image, DEFAULT_IMAGE];
  const [attempt, setAttempt] = useState(0);
  const src = candidates[attempt];
  // onError and the ref check can both report one failure: advance once per photo.
  const next = () => setAttempt((a) => (candidates[a] === src ? a + 1 : a));

  return (
    <aside className="hidden lg:flex lg:flex-col lg:justify-center lg:border-l lg:pl-10">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-gradient-to-br from-primary/15 via-primary/5 to-amber-100/60">
        {!src ? (
          <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-background/80 shadow-sm">
              <Gift className="h-11 w-11 text-primary" />
            </div>
          </div>
        ) : (
          // A plain img so a missing file falls back instead of erroring.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={next}
            // onError can fire before hydration; catch a load that already failed.
            ref={(el) => {
              if (el && el.complete && el.naturalWidth === 0) next();
            }}
          />
        )}
      </div>
      <h2 className="mt-5 text-xl font-bold leading-tight tracking-tight">
        {heading[0]}
        <br />
        {heading[1]}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
    </aside>
  );
}

/** Label (with an optional action on the right), control, then the error if any, otherwise the hint. */
export function AuthField({
  id,
  label,
  hint,
  error,
  action,
  children,
}: {
  id: string;
  label: React.ReactNode;
  hint?: string;
  error?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-[13px] font-semibold">{label}</Label>
        {action}
      </div>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

type PasswordInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  shown: boolean;
  onToggle: () => void;
};

/** A password input with a show/hide toggle. Pass `autoComplete` (new- or current-password). */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { shown, onToggle, className, ...props },
  ref,
) {
  return (
    <div className="relative">
      <Input ref={ref} type={shown ? 'text' : 'password'} className={cn('pr-10', className)} {...props} />
      <button
        type="button"
        onClick={onToggle}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
        aria-label={shown ? 'Hide password' : 'Show password'}
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});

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
  /** Extra control at the right edge (the password eye). */
  trailing?: React.ReactNode;
};

/**
 * An input whose label sits inside it (a floating label: never lost the way a
 * placeholder-only label is). Errors still show under the field.
 */
export const FloatingInput = forwardRef<HTMLInputElement, FloatingInputProps>(function FloatingInput(
  { id, label, hint, error, trailing, className, type, ...props },
  ref,
) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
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
          aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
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
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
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
};

/** A native select in the same box, its label always at the top. */
export const FloatingSelect = forwardRef<HTMLSelectElement, FloatingSelectProps>(function FloatingSelect(
  { id, label, error, className, children, ...props },
  ref,
) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="space-y-1">
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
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
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});

/** A line, "or", a line. */
export function AuthDivider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** "Continue with Google": a full page navigation to the API's OAuth start. */
export function GoogleButton({ onClick }: { onClick?: () => void }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  return (
    <a
      href={`${apiUrl}/api/v1/auth/google`}
      onClick={onClick}
      className="flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-input bg-background text-sm font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
      </svg>
      Continue with Google
    </a>
  );
}
