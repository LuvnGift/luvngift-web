'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FloatingTextarea } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  useAdminSubscriptionAction,
  type AdminSubscriptionAction,
  type AdminSubscriptionDetail,
} from '@/hooks/use-admin';
import { ADMIN_REASON_MIN } from '@luvngift/shared';
import { ACTION_COPY } from './subscription-actions';

export { ACTION_COPY, actionsFor } from './subscription-actions';

/** The shortest reason the API accepts (adminSubscriptionActionSchema in @luvngift/shared). */
export const MIN_REASON = ADMIN_REASON_MIN;

export function ActionDialog({
  sub,
  action,
  onClose,
}: {
  sub: AdminSubscriptionDetail;
  action: AdminSubscriptionAction;
  onClose: () => void;
}) {
  const act = useAdminSubscriptionAction();
  const [reason, setReason] = useState('');
  const copy = ACTION_COPY[action];
  const canSave = reason.trim().length >= MIN_REASON && !act.isPending;

  const save = async () => {
    try {
      await act.mutateAsync({ id: sub.id, action, reason: reason.trim() });
      onClose();
    } catch {
      // surfaced by the hook
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !act.isPending) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.label}</DialogTitle>
          <DialogDescription>{copy.effect(sub)}</DialogDescription>
        </DialogHeader>
        <FloatingTextarea
          id="action-reason"
          label="Reason (emailed to the subscriber)"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          note={
            reason.trim().length > 0 && reason.trim().length < MIN_REASON
              ? 'A few more words, please.'
              : 'For example: you asked us by WhatsApp to pause while you travel.'
          }
        />
        <div className="flex gap-2 pt-1">
          <Button onClick={save} disabled={!canSave} variant={action === 'CANCEL' ? 'destructive' : 'default'}>
            {act.isPending ? <><Spinner size="sm" className="mr-2" />Saving…</> : 'Confirm and email subscriber'}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={act.isPending}>Back</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
