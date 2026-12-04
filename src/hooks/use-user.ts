'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import type { UpdateProfileInput, UpdateLocationInput } from '@luvngift/shared';
import { toast } from 'sonner';
import { disconnectSocket } from '@/lib/socket';
import type { DeleteAccountInput } from '@luvngift/shared';

export const useUpdateProfile = () => {
  const qc = useQueryClient();
  const { setUser } = useAuthStore();
  return useMutation<any, Error, UpdateProfileInput>({
    mutationFn: (data) => api.patch('/api/v1/users/me', data).then((r) => r.data.data),
    onSuccess: (user) => {
      setUser(user);
      qc.invalidateQueries({ queryKey: ['me'] });
      toast.success('Profile updated.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Update failed.'),
  });
};

/**
 * Saves the billing address. `silent` is for checkout, where moving on to the
 * next step is the feedback; the account page keeps the toast, because without
 * it the only way to tell the save had worked was to reload.
 */
export const useSetLocation = (options?: { silent?: boolean }) => {
  const qc = useQueryClient();
  const { setUser } = useAuthStore();
  return useMutation<any, Error, UpdateLocationInput>({
    mutationFn: (data) => api.patch('/api/v1/users/me', data).then((r) => r.data.data),
    onSuccess: (user) => {
      setUser(user);
      qc.invalidateQueries({ queryKey: ['me'] });
      if (!options?.silent) toast.success('Your changes have been saved.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not save your billing address.'),
  });
};

export type { DeleteAccountInput } from '@luvngift/shared';

/**
 * Permanently deletes the signed-in account. On success the API has already
 * cleared the auth cookies; this tears down the client the same way logout
 * does, with a hard navigation so no authenticated page survives in cache.
 */
export const useDeleteAccount = () => {
  const { clearAuth } = useAuthStore();
  const qc = useQueryClient();
  return useMutation<void, any, DeleteAccountInput>({
    mutationFn: (data) => api.delete('/api/v1/users/me', { data }).then(() => undefined),
    onSuccess: () => {
      clearAuth();
      disconnectSocket();
      qc.clear();
      window.location.href = '/?account=deleted';
    },
  });
};
