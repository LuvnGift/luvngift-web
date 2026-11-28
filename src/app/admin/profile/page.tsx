'use client';

import { useMe } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { ChangePasswordCard } from '@/components/account/change-password-card';
import { TwoFactorCard } from '@/components/account/two-factor-card';

/**
 * The signed-in admin's own security settings. They used to be reachable only
 * through the customer account page, which showed billing, saved cards and
 * subscriptions to someone who cannot shop, outside the dashboard. The cards
 * are the same components /account uses.
 */
export default function AdminProfilePage() {
  const { data: me, isLoading } = useMe();

  if (isLoading || !me) {
    return <div className="flex justify-center py-16"><Spinner size="lg" /></div>;
  }

  const name = [me.firstName, me.lastName].filter(Boolean).join(' ') || me.username;
  const hasPassword = (me as { hasPassword?: boolean }).hasPassword !== false;

  const initials = (
    [me.firstName, me.lastName].filter(Boolean).map((s) => s![0]).join('') || me.username.slice(0, 2)
  ).toUpperCase();
  const twoFactorOn = Boolean(me.twoFactorEnabled);

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My profile</h1>
        <p className="text-muted-foreground text-sm">Your sign-in and security settings.</p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
            aria-hidden="true"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold">{name}</p>
            <p className="text-muted-foreground truncate text-sm">@{me.username} · {me.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>Admin</Badge>
            <Badge variant={twoFactorOn ? 'success' : 'warning'}>
              {twoFactorOn ? '2FA on' : '2FA off'}
            </Badge>
            <Badge variant="outline">{hasPassword ? 'Password sign-in' : 'Google sign-in'}</Badge>
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TwoFactorCard
          enabled={twoFactorOn}
          description="Required to pay partners, change their bank details and send bank-details links."
        />

        {hasPassword ? (
          <ChangePasswordCard />
        ) : (
          <Card>
            <CardContent className="text-muted-foreground p-6 text-sm">
              You sign in with Google, so there is no password to change here.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
