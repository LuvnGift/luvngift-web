'use client';

import { Fragment, useState } from 'react';
import { useAdminUsers, useDeactivateUser, useReactivateUser } from '@/hooks/use-admin';
import { useMe } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { ChevronDown, ChevronLeft, ChevronRight, UserX, UserCheck, CheckCircle, XCircle, Search, ShieldAlert } from 'lucide-react';
import { Input } from '@/components/ui/input';

export default function AdminUsersPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [includeDeactivated, setIncludeDeactivated] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data, isLoading } = useAdminUsers(page, 20, { search, includeDeactivated });
  const deactivate = useDeactivateUser();
  const reactivate = useReactivateUser();
  const { data: me } = useMe();

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  const handleDeactivate = (userId: string, username: string) => {
    if (!confirm(`Deactivate user "${username}"? This is a soft delete and can be reversed.`)) return;
    deactivate.mutate(userId);
  };


  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const users = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Users</h1>
        <p className="text-muted-foreground text-sm">View and manage platform users.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={submitSearch} className="flex flex-1 gap-2 min-w-[240px]">
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name, username, email or phone"
          />
          <Button type="submit" variant="outline">
            <Search className="h-4 w-4" />
            <span className="sr-only">Search</span>
          </Button>
          {search && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => { setSearchInput(''); setSearch(''); setPage(1); }}
            >
              Clear
            </Button>
          )}
        </form>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeDeactivated}
            onChange={(e) => { setIncludeDeactivated(e.target.checked); setPage(1); }}
          />
          Show deactivated
        </label>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="w-8 px-2 py-3" />
                  <th className="px-4 py-3 text-left font-medium">User</th>
                  <th className="px-4 py-3 text-left font-medium">Email</th>
                  <th className="px-4 py-3 text-left font-medium">Location</th>
                  <th className="px-4 py-3 text-right font-medium">Orders</th>
                  <th className="px-4 py-3 text-left font-medium">Role</th>
                  <th className="px-4 py-3 text-left font-medium">Verified</th>
                  <th className="px-4 py-3 text-left font-medium">2FA</th>
                  <th className="px-4 py-3 text-left font-medium">Joined</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS} className="px-4 py-12 text-center text-muted-foreground">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((user: AdminUserRow) => {
                    const isOpen = expanded === user.id;
                    const name = fullName(user);
                    return (
                    <Fragment key={user.id}>
                    <tr className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="px-2 py-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          aria-expanded={isOpen}
                          aria-label={isOpen ? 'Hide details' : 'Show details'}
                          onClick={() => setExpanded(isOpen ? null : user.id)}
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </Button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{name ?? user.username}</div>
                        {name && <div className="text-muted-foreground text-xs">@{user.username}</div>}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{user.email}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {[user.billingCity, user.buyerProvince, user.buyerCountry].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{user._count?.orders ?? 0}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant={user.role === 'ADMIN' ? 'default' : 'secondary'}>
                            {user.role}
                          </Badge>
                          {user.deletedAt && <Badge variant="outline">Deactivated</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {user.emailVerified ? (
                          <CheckCircle className="h-4 w-4 text-green-600" />
                        ) : (
                          <XCircle className="h-4 w-4 text-muted-foreground" />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {user.twoFactorEnabled ? (
                          <CheckCircle className="h-4 w-4 text-green-600" />
                        ) : user.role === 'ADMIN' ? (
                          <span
                            className="flex items-center gap-1 text-xs text-amber-700"
                            title="This admin can issue refunds and read customer data without a second factor"
                          >
                            <ShieldAlert className="h-4 w-4" /> Off
                          </span>
                        ) : (
                          <XCircle className="text-muted-foreground h-4 w-4" />
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {me?.id === user.id ? (
                          <span className="text-muted-foreground text-xs">This is you</span>
                        ) : user.deletedAt ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => reactivate.mutate(user.id)}
                            disabled={reactivate.isPending}
                          >
                            <UserCheck className="mr-1 h-3 w-3" />
                            Reactivate
                          </Button>
                        ) : user.role === 'ADMIN' ? (
                          <span className="text-muted-foreground text-xs">
                            Manage in Admin Access
                          </span>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleDeactivate(user.id, user.username)}
                            disabled={deactivate.isPending}
                          >
                            <UserX className="h-3 w-3 mr-1" />
                            Deactivate
                          </Button>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="border-b bg-muted/20">
                        <td colSpan={COLUMNS} className="px-6 py-4">
                          <UserDetails user={user} />
                        </td>
                      </tr>
                    )}
                    </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {meta.page} of {meta.totalPages} ({meta.total} users)
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const COLUMNS = 10;

interface AdminUserAddress {
  id: string;
  recipientName: string;
  recipientPhone: string;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string | null;
  isDefault: boolean;
}

interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  role: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  deletedAt: string | null;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  preferredCurrency: string | null;
  buyerCountry: string | null;
  buyerProvince: string | null;
  billingStreet: string | null;
  billingStreet2: string | null;
  billingCity: string | null;
  billingPostalCode: string | null;
  addresses?: AdminUserAddress[];
  _count?: { orders: number; subscriptions: number };
}

function fullName(user: AdminUserRow): string | null {
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return name || null;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-0.5">{children || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}

function UserDetails({ user }: { user: AdminUserRow }) {
  const billingLines = [
    user.billingStreet,
    user.billingStreet2,
    [user.billingCity, user.buyerProvince, user.billingPostalCode].filter(Boolean).join(', '),
    user.buyerCountry,
  ].filter(Boolean);
  const addresses = user.addresses ?? [];

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <dl className="space-y-3">
        <Field label="Full name">{fullName(user)}</Field>
        <Field label="Phone">
          {user.phone && <a href={`tel:${user.phone}`} className="hover:underline">{user.phone}</a>}
        </Field>
        <Field label="Email">
          <a href={`mailto:${user.email}`} className="hover:underline break-all">{user.email}</a>
        </Field>
        <Field label="Currency">{user.preferredCurrency}</Field>
        <Field label="Activity">
          {(user._count?.orders ?? 0)} orders · {(user._count?.subscriptions ?? 0)} subscriptions
        </Field>
      </dl>

      <div>
        <p className="text-muted-foreground text-xs">Billing address</p>
        {billingLines.length > 0 ? (
          <address className="mt-0.5 not-italic leading-relaxed">
            {billingLines.map((line, i) => <div key={i}>{line}</div>)}
          </address>
        ) : (
          <p className="text-muted-foreground mt-0.5">Not saved yet</p>
        )}
      </div>

      <div>
        <p className="text-muted-foreground text-xs">Recipients in Nigeria ({addresses.length})</p>
        {addresses.length === 0 ? (
          <p className="text-muted-foreground mt-0.5">None saved</p>
        ) : (
          <ul className="mt-1 space-y-3">
            {addresses.map((a) => (
              <li key={a.id} className="leading-relaxed">
                <div className="font-medium">
                  {a.recipientName}
                  {a.isDefault && <Badge variant="secondary" className="ml-2 text-[10px]">Default</Badge>}
                </div>
                <div>{a.street}</div>
                <div>{[a.city, a.state, a.postalCode].filter(Boolean).join(', ')}{a.country ? `, ${a.country}` : ''}</div>
                <div className="text-muted-foreground">{a.recipientPhone}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
