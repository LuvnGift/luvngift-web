'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  CreatePartnerRequestInput,
  DecidePartnerRequestInput,
  OpsPartnerActiveInput,
  OpsPartnerDetail,
  PartnerRequestKind,
  PartnerRequestStatus,
  PartnerRequestView,
} from '@luvngift/shared';
import { api } from '@/lib/api';
import { opsKeys, type Paged } from '@/hooks/use-ops';

/**
 * Partner requests: the Head of Partner Network asks (/ops), head office
 * decides (/admin/partner-requests). Both read the same `PartnerRequestView`.
 */

const errorMessage = (err: any, fallback: string) => err?.response?.data?.error?.message ?? fallback;

export interface PartnerRequestParams {
  page: number;
  status?: PartnerRequestStatus;
  kind?: PartnerRequestKind;
  vendorId?: string;
}

export const requestKeys = {
  all: ['partner-requests'] as const,
  list: (scope: 'ops' | 'admin', p: object) => ['partner-requests', scope, p] as const,
  count: ['partner-requests', 'count'] as const,
};

const listFrom = (scope: 'ops' | 'admin') => (params: PartnerRequestParams) =>
  api
    .get(scope === 'ops' ? '/api/v1/ops/requests' : '/api/v1/admin/partner-requests', { params: { ...params, limit: 20 } })
    .then((r) => r.data.data as Paged<PartnerRequestView>);

export const useOpsPartnerRequests = (params: PartnerRequestParams, enabled = true) =>
  useQuery({
    queryKey: requestKeys.list('ops', params),
    queryFn: () => listFrom('ops')(params),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useAdminPartnerRequests = (params: PartnerRequestParams) =>
  useQuery({
    queryKey: requestKeys.list('admin', params),
    queryFn: () => listFrom('admin')(params),
    placeholderData: keepPreviousData,
  });

/** The admin nav badge. Polls gently; a decision invalidates it at once. */
export const usePendingPartnerRequestCount = () =>
  useQuery({
    queryKey: requestKeys.count,
    queryFn: () => api.get('/api/v1/admin/partner-requests/count').then((r) => r.data.data.pending as number),
    refetchInterval: 5 * 60 * 1000,
    retry: false,
  });

export const useCreatePartnerRequest = (vendorId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePartnerRequestInput) =>
      api.post(`/api/v1/ops/partners/${vendorId}/requests`, input).then((r) => r.data.data as PartnerRequestView),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: requestKeys.all });
      toast.success('Sent to head office for a decision');
    },
    onError: (err) => toast.error(errorMessage(err, 'Could not send the request')),
  });
};

export const useWithdrawPartnerRequest = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/ops/requests/${id}/withdraw`).then((r) => r.data.data as PartnerRequestView),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: requestKeys.all });
      toast.success('Request withdrawn');
    },
    onError: (err) => toast.error(errorMessage(err, 'Could not withdraw the request')),
  });
};

export const useDecidePartnerRequest = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: DecidePartnerRequestInput & { id: string }) =>
      api.post(`/api/v1/admin/partner-requests/${id}/decision`, body).then((r) => r.data.data as PartnerRequestView),
    onSuccess: (view) => {
      qc.invalidateQueries({ queryKey: requestKeys.all });
      qc.invalidateQueries({ queryKey: ['ops'] });
      qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success(view.status === 'APPROVED' ? 'Approved and applied' : 'Declined');
    },
    onError: (err) => toast.error(errorMessage(err, 'Could not record the decision')),
  });
};

export const useOpsSetPartnerActive = (vendorId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: OpsPartnerActiveInput) =>
      api.patch(`/api/v1/ops/partners/${vendorId}/active`, input).then((r) => r.data.data as OpsPartnerDetail),
    onSuccess: (data, input) => {
      qc.setQueryData(opsKeys.partner(vendorId), data);
      qc.invalidateQueries({ queryKey: ['ops', 'partners'] });
      toast.success(input.isActive ? 'Partner reinstated. Head office has been told.' : 'Partner deactivated. Head office has been told.');
    },
    onError: (err) => toast.error(errorMessage(err, 'Could not change the partner')),
  });
};
