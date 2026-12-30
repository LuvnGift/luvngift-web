'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  useMaintenanceStatus,
  useRunMaintenance,
  type MaintenanceTask,
  type MaintenanceTaskStatus,
} from '@/hooks/use-admin';

/** What each task does and which promise it keeps, in plain words. */
const TASKS: Record<MaintenanceTask, { title: string; when: string; what: string; promise: string }> = {
  'retention:sweep': {
    title: 'Data retention cleanup',
    when: 'Every day at 03:00 UTC',
    what: 'Deletes guest support chats with no messages for 24 months, job applications (and their CV files) 12 months after the role closed, and rejected vendor applications after 12 months.',
    promise: 'Privacy Policy § 6',
  },
  'subscriptions:apply-price-changes': {
    title: 'Apply scheduled price changes',
    when: 'Every day at 01:00 UTC',
    what: 'Moves existing subscribers to a new price once its effective date arrives. Changes are scheduled by publishing a plan’s pricing.',
    promise: 'Terms § 9',
  },
  'subscriptions:margin-check': {
    title: 'Subscription margin check',
    when: 'Every day at 12:00 UTC',
    what: "Re-prices every live subscription price at today's exchange rate and emails you about any whose markup has fallen more than the tolerance below its plan's. Republish the plan's pricing to fix it.",
    promise: 'Pricing',
  },
  'bundles:margin-check': {
    title: 'Bundle margin check',
    when: 'Every day at 12:05 UTC',
    what: "Re-prices every derived bundle price at today's exchange rate and emails you about any whose markup has fallen more than the tolerance below its own. Republish the bundle's price to fix it; the new price applies from the next checkout.",
    promise: 'Pricing',
  },
  'vendors:weekly-digest': {
    title: 'Weekly vendor email',
    when: 'Mondays at 06:00 UTC (07:00 Lagos)',
    what: 'Emails each active vendor their open orders, the subscription deliveries coming to them in the next 7 days, and one combined shopping list. Vendors with nothing that week get no email.',
    promise: 'Fulfilment',
  },
  'subscriptions:first-charge-reminders': {
    title: 'First-charge reminders',
    when: 'Every day at 08:00 UTC',
    what: 'Emails each subscriber who booked a later start about three days before their first charge, with the date and amount, so they can change the box or cancel at no cost first. Subscribers who booked inside those three days are not emailed.',
    promise: 'Terms § 9',
  },
  'points:expiry-reminders': {
    title: 'Points expiry reminders',
    when: 'Every day at 08:15 UTC',
    what: 'Emails each subscriber whose points start expiring within about 30 days, once per batch of points, so they can spend them first.',
    promise: 'Terms § 9',
  },
  'subscriptions:annual-deliveries': {
    title: 'Annual plan deliveries',
    when: 'Every day at 00:30 UTC',
    what: "Creates the next delivery order for each paid annual subscription whose date has come round. A missed run catches up on the next one and never repeats a delivery.",
    promise: 'Fulfilment',
  },
  'reviews:request-emails': {
    title: 'Review requests',
    when: 'Every day at 15:00 UTC',
    what: 'Emails each buyer once, 2 to 14 days after their order was delivered, asking them to rate it. A subscription is asked about its first delivery only. No reward is offered.',
    promise: 'Customer reviews',
  },
  'marketing:weekly-bundles': {
    title: 'Weekly bundle email',
    when: 'Thursdays at 16:00 UTC (11:00 Toronto, 16:00 London)',
    what: "Emails this week's featured bundles (set on Marketing, or picked automatically) to customers who opted in, skipping anyone who paid for an order in the last 14 days. Each person gets each week's email once.",
    promise: 'Privacy Policy § 3 (opt-in only)',
  },
  'ops:follow-up-digest': {
    title: 'Partner network morning email',
    when: 'Every day at 06:00 UTC (07:00 Lagos)',
    what: "Emails each staff member with order alerts their own follow-ups that are due, plus paid orders waiting for a partner, links not opened in 48 hours and overdue deliveries. Nobody with nothing to do is emailed.",
    promise: 'Partner network',
  },
  'payments:record-settlement': {
    title: 'Stripe settlement records',
    when: 'Every hour at :20',
    what: "Records what Stripe actually settled for each new payment: the amount, currency, exchange rate and fee. The dashboard's revenue uses Stripe's own CA$ amount once it is recorded. The first run also fills in every earlier payment.",
    promise: 'Accounting',
  },
  'sales:transitions': {
    title: 'Sale start and end refresh',
    when: 'Every hour at :05',
    what: 'Refreshes the shop when a sale started or ended in the last hour. Each sale already refreshes it at its exact start and end; this catches any refresh lost while the job queue was down.',
    promise: 'Sales',
  },
  'refunds:timeliness': {
    title: 'Refund deadline check',
    when: 'Weekdays at 13:00 UTC',
    what: 'Emails you about refund requests older than 5 business days, and refunds Stripe has not settled after 5 business days.',
    promise: 'Refund Policy § 7',
  },
};

/**
 * A task the API knows and this page does not yet (the API added two before
 * this map caught up, and `meta.title` on undefined crashed the whole page).
 */
function metaFor(task: string) {
  return (
    TASKS[task as MaintenanceTask] ?? {
      title: task,
      when: 'Scheduled',
      what: 'An automated task. Its description has not been added to this page yet.',
      promise: 'an operational promise',
    }
  );
}

const RESULT_LABELS: Record<string, string> = {
  guestChats: 'Guest chats',
  jobApplications: 'Job applications',
  jobApplicationFailures: 'Applications that could not be deleted',
  rejectedVendors: 'Rejected vendor applications',
  changes: 'Price changes due',
  moved: 'Subscribers moved',
  failed: 'Failed (retried on the next run)',
  due: 'Due',
  sent: 'Emails sent',
  skipped: 'Skipped (already asked)',
  made: 'Delivery orders created',
  overdueRequests: 'Overdue refund requests',
  stuckRefunds: 'Unsettled refunds',
  checked: 'Plans checked',
  belowMargin: 'Prices below target margin',
  digestsSent: 'Vendor emails sent',
  nothingDue: 'Vendors with nothing this week',
  bundles: 'Bundles in the email',
  recipients: 'Recipients',
};

function ResultSummary({ result }: { result: unknown }) {
  if (!result || typeof result !== 'object') return null;
  const entries = Object.entries(result as Record<string, unknown>).filter(([k]) => k in RESULT_LABELS);
  if (entries.length === 0) return null;
  return (
    <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-sm">
      {entries.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{RESULT_LABELS[k]}</dt>
          <dd className="text-right font-medium tabular-nums">{String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString();

function TaskCard({ status }: { status: MaintenanceTaskStatus }) {
  const meta = metaFor(status.task);
  const run = useRunMaintenance();
  const [latest, setLatest] = useState<{
    dryRun: boolean;
    ranAt: string;
    queued?: boolean;
    alreadyQueued?: boolean;
    result: unknown;
  } | null>(null);
  const isRetention = status.task === 'retention:sweep';
  const isWeeklyEmail = status.task === 'marketing:weekly-bundles';
  const canPreview = isRetention || isWeeklyEmail;

  const trigger = (dryRun: boolean) => {
    if (isRetention && !dryRun && !confirm('Run the retention cleanup now? Anything past its retention limit is permanently deleted.')) {
      return;
    }
    if (isWeeklyEmail && !dryRun && !confirm("Send this week's email now to everyone who opted in? Nobody gets it twice.")) {
      return;
    }
    run.mutate({ task: status.task, dryRun }, { onSuccess: (data) => setLatest(data) });
  };

  const failedLast = Boolean(status.lastRun && !status.lastRun.ok);

  return (
    <Card className={failedLast ? 'border-red-300' : undefined}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{meta.title}</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">{meta.when} · keeps {meta.promise}</p>
          </div>
          <div className="flex gap-2">
            {canPreview && (
              <Button size="sm" variant="outline" onClick={() => trigger(true)} disabled={run.isPending}>
                Preview
              </Button>
            )}
            <Button size="sm" onClick={() => trigger(false)} disabled={run.isPending}>
              {run.isPending ? <Spinner size="sm" className="mr-2" /> : null}
              Run now
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">{meta.what}</p>

        {latest && (
          <div className="rounded-md border bg-muted/40 p-3">
            {latest.queued ? (
              <>
                <p className="font-medium">
                  {latest.alreadyQueued ? 'Already running' : 'Started'} ({when(latest.ranAt)})
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  It sends in the background, about one email every 0.6 seconds, so you can leave this page. The
                  result shows under the last run when it finishes.
                </p>
              </>
            ) : (
              <>
                <p className="font-medium">
                  {latest.dryRun
                    ? `Preview: nothing was ${isRetention ? 'deleted' : 'sent'}`
                    : 'Ran just now'}{' '}
                  ({when(latest.ranAt)})
                </p>
                <ResultSummary result={latest.result} />
                {latest.dryRun && isRetention && (
                  <p className="mt-2 text-xs text-muted-foreground">Counts show up to 200 per type.</p>
                )}
              </>
            )}
          </div>
        )}

        <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          <p>Next scheduled run: <span className="text-foreground">{status.nextRunAt ? when(status.nextRunAt) : '—'}</span></p>
          <p className="flex items-center gap-1">
            Last background run:{' '}
            {status.lastRun ? (
              <span className="flex items-center gap-1 text-foreground">
                {status.lastRun.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-600" aria-label="Succeeded" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-red-600" aria-label="Failed" />
                )}
                {when(status.lastRun.finishedAt)}
              </span>
            ) : (
              <span className="text-foreground">not yet</span>
            )}
          </p>
        </div>
        {status.lastRun && !status.lastRun.ok && status.lastRun.error && (
          <p className="text-xs text-red-700">Last run failed: {status.lastRun.error}</p>
        )}
        {status.lastRun?.ok && <ResultSummary result={status.lastRun.result} />}
      </CardContent>
    </Card>
  );
}

/**
 * The automated tasks that keep published promises (retention, price-change
 * notice, refund deadline). They run on their own; this page shows that they
 * did, and lets an admin run one now or preview the retention cleanup.
 */
export default function AdminMaintenancePage() {
  const { data, isLoading, isError } = useMaintenanceStatus();

  const tasks = data?.tasks ?? [];
  const failed = tasks.filter((t) => t.lastRun && !t.lastRun.ok).length;
  const healthy = tasks.filter((t) => t.lastRun?.ok).length;
  const notYet = tasks.filter((t) => !t.lastRun).length;
  // Failures first, so the one that needs attention is never below the fold.
  const ordered = [...tasks].sort((a, b) => rank(a) - rank(b));

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold">Maintenance</h1>
        <p className="text-sm text-muted-foreground max-w-3xl">
          Automated tasks that keep our privacy, refund and subscription promises. They run on their
          own — use this page to check they ran, or to run one now.
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryTile label="Job queue" value={data.redisAvailable ? 'Connected' : 'Offline'} tone={data.redisAvailable ? 'good' : 'warn'} />
          <SummaryTile label="Last run succeeded" value={String(healthy)} tone="good" />
          <SummaryTile label="Last run failed" value={String(failed)} tone={failed > 0 ? 'bad' : 'muted'} />
          <SummaryTile label="Not run yet" value={String(notYet)} tone="muted" />
        </div>
      )}

      {data && !data.redisAvailable && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <p>The job queue (Redis) is not connected, so nothing is scheduled right now. You can still run a task by hand.</p>
        </div>
      )}

      {isLoading && <div className="flex justify-center py-10"><Spinner /></div>}
      {isError && <p className="text-sm text-destructive">Could not load maintenance status.</p>}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {ordered.map((t) => <TaskCard key={t.task} status={t} />)}
      </div>
    </div>
  );
}

function rank(t: MaintenanceTaskStatus) {
  if (t.lastRun && !t.lastRun.ok) return 0;
  if (!t.lastRun) return 1;
  return 2;
}

const TONES = {
  good: 'text-green-700',
  warn: 'text-amber-700',
  bad: 'text-red-700',
  muted: 'text-foreground',
} as const;

function SummaryTile({ label, value, tone }: { label: string; value: string; tone: keyof typeof TONES }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</p>
    </div>
  );
}
