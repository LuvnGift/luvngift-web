'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingCart,
  Users,
  MessageSquare,
  Star,
  Megaphone,
  Tag,
  CalendarDays,
  Package,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  Map,
  Briefcase,
  Repeat,
  ShoppingBasket,
  ShieldCheck,
  Wrench,
  CalendarClock,
  ClipboardList,
  Banknote,
  UserCog,
  Compass,
  Inbox,
  HandCoins,
  Bell,
  Radar,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLogout } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import { ADMIN_PROFILE_PATH } from '@/lib/auth-redirect';
import { useAdminOrderActivity } from '@/hooks/use-order-live';
import { useAdminChatAlerts } from '@/hooks/use-admin-chat-live';
import { usePendingPartnerRequestCount } from '@/hooks/use-partner-requests';
import { useInboxLive, useInboxSummary, useMarkInboxRead } from '@/hooks/use-admin-inbox';
import { adminSectionOf, type AdminInboxSummary } from '@luvngift/shared';

const INBOX_PATH = '/admin/notifications';

/**
 * The count beside a sidebar item. Partner Requests counts requests still
 * waiting for a decision (work, cleared by deciding); Notifications counts
 * everything unread; every other section counts its unread inbox entries
 * (cleared by opening the section).
 */
function countFor(href: string, summary: AdminInboxSummary, pendingRequests: number): number {
  if (href === '/admin/partner-requests') return pendingRequests;
  if (href === INBOX_PATH) return summary.unread;
  const section = adminSectionOf(href);
  return section ? (summary.bySection[section] ?? 0) : 0;
}

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** Opening a section reads its entries, like opening a mail folder. */
function useClearSectionOnVisit(pathname: string, summary: AdminInboxSummary): void {
  const { mutate, isPending } = useMarkInboxRead();
  const section = adminSectionOf(pathname);
  const unread = section ? (summary.bySection[section] ?? 0) : 0;
  useEffect(() => {
    if (section && unread > 0 && !isPending) mutate(section);
  }, [section, unread, isPending, mutate]);
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/notifications', label: 'Notifications', icon: Bell },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingCart },
  { href: '/admin/occasions', label: 'Occasions', icon: CalendarDays },
  { href: '/admin/bundles', label: 'Bundles', icon: Package },
  { href: '/admin/sales', label: 'Sales', icon: Tag },
  { href: '/admin/subscriptions', label: 'Subscriptions', icon: CalendarClock },
  { href: '/admin/fulfilment', label: 'Fulfilment', icon: ClipboardList },
  { href: '/admin/subscription-plans', label: 'Plans', icon: Repeat },
  { href: '/admin/catalogue', label: 'Catalogue', icon: ShoppingBasket },
  { href: '/admin/vendors', label: 'Partners', icon: Store },
  { href: '/admin/partner-requests', label: 'Partner Requests', icon: Inbox },
  { href: '/admin/payouts', label: 'Payouts', icon: Banknote },
  { href: '/admin/staff-commission', label: 'Staff commission', icon: HandCoins },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/chat', label: 'Support Chat', icon: MessageSquare },
  { href: '/admin/reviews', label: 'Reviews', icon: Star },
  { href: '/admin/marketing', label: 'Marketing', icon: Megaphone },
  { href: '/admin/sources', label: 'Sources', icon: Radar },
  { href: '/admin/careers', label: 'Careers', icon: Briefcase },
  { href: '/admin/roadmap', label: 'Roadmap', icon: Map },
  { href: '/admin/admin-access', label: 'Team Access', icon: ShieldCheck },
  // What staff see (the ops dashboard); admins can open it too.
  { href: '/ops', label: 'Ops View', icon: Compass },
  { href: '/admin/maintenance', label: 'Maintenance', icon: Wrench },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminClientLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // Keeps the order lists fresh when a customer acts on a custom order. The
  // toast for it now comes from the inbox, like every other ops alert.
  useAdminOrderActivity();
  const pathname = usePathname();
  // Every alert emailed to ops, live, with an Open button to where it leads.
  const openLink = useCallback((link: string) => router.push(link), [router]);
  useInboxLive(openLink, pathname);
  const { data: inbox = { unread: 0, bySection: {} } } = useInboxSummary();
  useClearSectionOnVisit(pathname, inbox);
  // A customer's chat message alerts on every admin page but the chat itself.
  const openChat = useCallback(
    (sessionId: string) => router.push(`/admin/chat?session=${sessionId}`),
    [router],
  );
  useAdminChatAlerts(openChat, pathname.startsWith('/admin/chat'));
  const { mutate: logout } = useLogout();
  const { data: pendingRequests = 0 } = usePendingPartnerRequestCount();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2 border-b px-6">
        <Link href="/admin" className="flex items-center">
          <Image src="/images/luvngift.png" alt="Luvngift" width={48} height={48} className="object-contain" />
        </Link>
        <span className="font-semibold text-sm text-muted-foreground">Admin</span>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-4">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            // No prefetch: 17 links prefetched at once is what raced the
            // single-use refresh token (see isPrefetchRequest). The pages are
            // client-rendered, so prefetching saved little.
            prefetch={false}
            onClick={() => setSidebarOpen(false)}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive(item.href)
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
            <CountBadge count={countFor(item.href, inbox, pendingRequests)} />
          </Link>
        ))}
      </nav>

      <div className="space-y-1 border-t p-4">
        {/* Your own 2FA and password. Admins have no customer account page. */}
        <Link
          href={ADMIN_PROFILE_PATH}
          onClick={() => setSidebarOpen(false)}
          className={cn(
            'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
            isActive(ADMIN_PROFILE_PATH)
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <UserCog className="h-4 w-4" />
          My profile
        </Link>
        <Button
          variant="ghost"
          className="w-full justify-start gap-3 text-muted-foreground"
          onClick={() => logout()}
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-muted/30">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r bg-background md:block">
        {sidebar}
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 h-full bg-background shadow-xl">
            <button
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-5 p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar (mobile) */}
        <header className="flex h-14 items-center gap-4 border-b bg-background px-4 md:hidden">
          <Button variant="ghost" size="sm" onClick={() => setSidebarOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-semibold">Admin</span>
          <Link
            href={INBOX_PATH}
            prefetch={false}
            aria-label={`Notifications${inbox.unread ? `, ${inbox.unread} unread` : ''}`}
            className="relative ml-auto p-2 text-muted-foreground hover:text-foreground"
          >
            <Bell className="h-5 w-5" />
            {inbox.unread > 0 && (
              <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-4 text-primary-foreground">
                {inbox.unread > 99 ? '99+' : inbox.unread}
              </span>
            )}
          </Link>
        </header>

        <main id="main-content" className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
