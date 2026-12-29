'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import type { AdminInboxSection, AdminNotificationView } from '@luvngift/shared';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Pager } from '@/components/ops/ops-ui';
import { cn } from '@/lib/utils';
import {
  useInboxList,
  useInboxSummary,
  useMarkInboxRead,
  useMarkNotificationRead,
} from '@/hooks/use-admin-inbox';

/** The sidebar's names for the sections, so a filter reads like the menu. */
const SECTION_LABEL: Record<AdminInboxSection, string> = {
  orders: 'Orders',
  subscriptions: 'Subscriptions',
  'subscription-plans': 'Plans',
  bundles: 'Bundles',
  vendors: 'Partners',
  'partner-requests': 'Partner Requests',
  chat: 'Support Chat',
  reviews: 'Reviews',
  users: 'Users',
  careers: 'Careers',
  maintenance: 'Maintenance',
  other: 'Other',
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Entry({ entry, onOpen }: { entry: AdminNotificationView; onOpen: (e: AdminNotificationView) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className={cn(
          'flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors hover:bg-muted',
          entry.isRead ? 'bg-background' : 'border-primary/30 bg-primary/5',
        )}
      >
        <span
          aria-hidden
          className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', entry.isRead ? 'bg-transparent' : 'bg-primary')}
        />
        <span className="min-w-0 flex-1">
          <span className={cn('block text-sm', !entry.isRead && 'font-semibold')}>{entry.title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {SECTION_LABEL[entry.section]} · {when(entry.createdAt)}
            {!entry.isRead && <span className="sr-only"> · unread</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

/**
 * Every alert emailed to ops, newest first. Opening one marks it read and goes
 * where it leads; read state is per admin.
 */
export default function AdminNotificationsPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [section, setSection] = useState<AdminInboxSection | undefined>();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { data: summary } = useInboxSummary();
  const { data, isLoading } = useInboxList({ page, section, unread: unreadOnly });
  const markOne = useMarkNotificationRead();
  const markAll = useMarkInboxRead();

  const open = (entry: AdminNotificationView) => {
    if (!entry.isRead) markOne.mutate(entry.id);
    if (entry.link) router.push(entry.link);
  };
  const pick = (next?: AdminInboxSection) => {
    setSection(next);
    setPage(1);
  };
  const sections = (Object.keys(SECTION_LABEL) as AdminInboxSection[]).filter(
    (s) => (summary?.bySection[s] ?? 0) > 0 || s === section,
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Every alert we email to ops, kept here so nothing is missed while you are away.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!summary?.unread || markAll.isPending}
          onClick={() => markAll.mutate(section)}
        >
          <CheckCheck className="mr-2 h-4 w-4" />
          Mark {section ? SECTION_LABEL[section] : 'all'} read
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={section ? 'outline' : 'default'} onClick={() => pick(undefined)}>
          All{summary?.unread ? ` (${summary.unread})` : ''}
        </Button>
        {sections.map((s) => (
          <Button key={s} size="sm" variant={section === s ? 'default' : 'outline'} onClick={() => pick(s)}>
            {SECTION_LABEL[s]}
            {summary?.bySection[s] ? ` (${summary.bySection[s]})` : ''}
          </Button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
          />
          Unread only
        </label>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Spinner /></div>
      ) : !data?.data.length ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border bg-background py-12 text-sm text-muted-foreground">
          <Bell className="h-6 w-6" />
          {unreadOnly ? 'You are all caught up.' : 'Nothing here yet.'}
        </div>
      ) : (
        <ul className="space-y-2">
          {data.data.map((entry) => (
            <Entry key={entry.id} entry={entry} onOpen={open} />
          ))}
        </ul>
      )}

      <Pager page={page} totalPages={data?.meta.totalPages ?? 0} onPage={setPage} />
    </div>
  );
}
