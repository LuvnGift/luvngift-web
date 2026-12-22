'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AdminCommissionMonth, OpsCommission, RecordCommissionPaymentInput } from '@luvngift/shared';
import { api } from '@/lib/api';

/**
 * Staff commission: a fixed naira amount per delivered order. Staff read their
 * own (/ops/commission); admin sets rates and records payments, both with 2FA.
 */

const errorMessage = (err: any, fallback: string) => err?.response?.data?.error?.message ?? fallback;

export const commissionKeys = {
  mine: (month?: string) => ['ops', 'commission', month ?? 'current'] as const,
  admin: (month?: string) => ['admin', 'staff-commission', month ?? 'current'] as const,
};

export const useMyCommission = (month?: string) =>
  useQuery<OpsCommission>({
    queryKey: commissionKeys.mine(month),
    queryFn: () => api.get('/api/v1/ops/commission', { params: month ? { month } : {} }).then((r) => r.data.data),
    placeholderData: keepPreviousData,
  });

export const useAdminCommission = (month?: string) =>
  useQuery<AdminCommissionMonth>({
    queryKey: commissionKeys.admin(month),
    queryFn: () => api.get('/api/v1/admin/staff-commission', { params: month ? { month } : {} }).then((r) => r.data.data),
    placeholderData: keepPreviousData,
  });

export const useSetCommissionRate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, amountNgn, totpCode }: { userId: string; amountNgn: number; totpCode: string }) =>
      api.put(`/api/v1/admin/staff/${userId}/commission`, { amountNgn, totpCode }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'staff-commission'] });
      toast.success('Commission rate saved');
    },
    onError: (err) => toast.error(errorMessage(err, 'Could not save the rate')),
  });
};

export const useRecordCommissionPayment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RecordCommissionPaymentInput) =>
      api.post('/api/v1/admin/staff-commission/payments', body).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'staff-commission'] });
      toast.success('Payment recorded. A statement was emailed.');
    },
    onError: (err) => toast.error(errorMessage(err, 'Could not record the payment')),
  });
};
