'use client';

/**
 * One order, as a page (it was a dialog stacking ~20 sections). The header and
 * the next-step banner are always visible; the rest is split into tabs, kept
 * in the URL (`?tab=`) so a link can open the part that needs work.
 */

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useAdminOrder } from '@/hooks/use-admin';
import { Spinner } from '@/components/ui/spinner';
import {
  adminOrderHref,
  parseOrderSection,
  sectionsFor,
  type OrderSection,
} from '@/lib/admin-order-sections';
import { AssignVendorDialog, UpdateStatusDialog } from '../order-dialogs';
import { ActivityTab } from './activity-tab';
import { ConversationTab } from './conversation-tab';
import { FulfilmentTab } from './fulfilment-tab';
import { MoneyTab } from './money-tab';
import { NextStepBanner, OrderHeader } from './order-header';
import { OverviewTab } from './overview-tab';

function SectionTabs({
  order,
  current,
  onSelect,
}: {
  order: any;
  current: OrderSection;
  onSelect: (s: OrderSection) => void;
}) {
  return (
    <div role="tablist" aria-label="Order sections" className="flex gap-1 overflow-x-auto border-b">
      {sectionsFor(order).map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={s.id === current}
          onClick={() => onSelect(s.id)}
          className={`whitespace-nowrap px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            s.id === current
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

function NotFound() {
  return (
    <div className="space-y-3">
      <Link href="/admin/orders" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
        <ArrowLeft className="h-4 w-4" /> All orders
      </Link>
      <p className="text-sm text-muted-foreground">This order could not be loaded. It may have been deleted.</p>
    </div>
  );
}

export default function AdminOrderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: order, isLoading, isError } = useAdminOrder(id);
  // The status dialog can open preselected (a custom order's "Cancel request").
  const [statusTarget, setStatusTarget] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);

  const open = useCallback(
    (s: OrderSection) => router.replace(adminOrderHref(id, s), { scroll: false }),
    [router, id],
  );

  if (isLoading) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>;
  if (isError || !order) return <NotFound />;

  const section = parseOrderSection(searchParams.get('tab'), order);

  return (
    <div className="space-y-5 max-w-5xl">
      <OrderHeader order={order} onChangeStatus={() => setStatusTarget(order.status)} />
      <NextStepBanner order={order} current={section} onOpen={open} />
      <SectionTabs order={order} current={section} onSelect={open} />

      <div role="tabpanel">
        {section === 'overview' && <OverviewTab order={order} />}
        {section === 'fulfilment' && <FulfilmentTab order={order} onAssign={() => setAssigning(true)} />}
        {section === 'money' && <MoneyTab order={order} />}
        {section === 'conversation' && <ConversationTab order={order} onChangeStatus={setStatusTarget} />}
        {section === 'activity' && <ActivityTab order={order} />}
      </div>

      {assigning && <AssignVendorDialog order={order} onClose={() => setAssigning(false)} />}
      {statusTarget && (
        <UpdateStatusDialog order={order} initialStatus={statusTarget} onClose={() => setStatusTarget(null)} />
      )}
    </div>
  );
}
