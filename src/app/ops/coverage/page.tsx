'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useOpsCoverage } from '@/hooks/use-ops';

type Filter = 'all' | 'gaps' | 'no-backup';

/**
 * Every state and the approved partners able to take work there. No partner
 * is a gap (an order there waits for someone to be found); one partner means
 * no backup when they are busy or ill.
 */
export default function OpsCoveragePage() {
  const { data, isLoading } = useOpsCoverage();
  const [filter, setFilter] = useState<Filter>('all');

  if (isLoading) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>;
  const rows = data ?? [];
  const gaps = rows.filter((r) => r.partners.length === 0).length;
  const noBackup = rows.filter((r) => r.partners.length === 1).length;
  const shown = rows.filter((r) =>
    filter === 'gaps' ? r.partners.length === 0 : filter === 'no-backup' ? r.partners.length === 1 : true,
  );

  const tabs: [Filter, string][] = [
    ['all', `All states (${rows.length})`],
    ['gaps', `No partner (${gaps})`],
    ['no-backup', `No backup (${noBackup})`],
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Coverage</h1>
        <p className="text-muted-foreground text-sm">Approved, active partners in each state, and who is applying.</p>
      </div>
      <div className="flex flex-wrap gap-1 rounded-lg border p-1">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-md px-3 py-1 text-sm ${filter === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Card>
        <CardContent className="p-0">
          <ul className="divide-y">
            {shown.map((r) => (
              <li key={r.state} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span className="w-40 font-medium">{r.state}</span>
                <span className="min-w-0 flex-1">
                  {r.partners.length === 0 ? (
                    <Badge variant="destructive">No partner</Badge>
                  ) : (
                    r.partners.map((p, i) => (
                      <span key={p.id}>
                        {i > 0 && ', '}
                        <Link href={`/ops/partners/${p.id}`} className="underline">{p.name}</Link>
                      </span>
                    ))
                  )}
                  {r.partners.length === 1 && <Badge variant="secondary" className="ml-2">No backup</Badge>}
                </span>
                {r.pendingApplicants > 0 && (
                  <Link href={`/ops/partners?state=${encodeURIComponent(r.state)}`} className="text-muted-foreground text-xs underline">
                    {r.pendingApplicants} applying
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
