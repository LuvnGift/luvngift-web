'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import axios from 'axios';
import { api } from '@/lib/api';
import type {
  AdminMarketingIssueInput,
  FunnelMetrics,
  MarketingConsentSource,
  MarketingIssue,
  MarketingIssueHistoryRow,
  MarketingIssuePreview,
  MarketingPreference,
  PolicyNoticeStatus,
} from '@luvngift/shared';

const errorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.error?.message ?? fallback;

const PREFERENCE_KEY = ['marketing', 'preference'] as const;

// ── The customer's own choice ────────────────────────────────────────────────

export const useMarketingPreference = (enabled = true) =>
  useQuery<MarketingPreference>({
    queryKey: PREFERENCE_KEY,
    queryFn: () => api.get('/api/v1/marketing/preference').then((r) => r.data.data),
    enabled,
    staleTime: 5 * 60 * 1000,
  });

export const useSetMarketingPreference = () => {
  const qc = useQueryClient();
  return useMutation<MarketingPreference, Error, { optIn: boolean; source: MarketingConsentSource }>({
    mutationFn: (body) => api.put('/api/v1/marketing/preference', body).then((r) => r.data.data),
    onSuccess: (data, { optIn }) => {
      qc.setQueryData(PREFERENCE_KEY, data);
      toast.success(optIn ? 'You’re on the list. Look out for our next email.' : 'You won’t get marketing emails from us.');
    },
    onError: (err) => toast.error(errorMessage(err, 'That could not be saved. Please try again.')),
  });
};

export const useDismissMarketingPrompt = () => {
  const qc = useQueryClient();
  return useMutation<MarketingPreference, Error, void>({
    mutationFn: () => api.post('/api/v1/marketing/prompt-dismissed').then((r) => r.data.data),
    onSuccess: (data) => qc.setQueryData(PREFERENCE_KEY, data),
  });
};

// ── Unsubscribe link (no sign-in: the token is the credential) ──────────────
// Plain axios, not the shared client: there is no session to send or refresh.

export const useUnsubscribeStatus = (token: string) =>
  useQuery<{ optedIn: boolean }>({
    queryKey: ['marketing', 'unsubscribe', token],
    queryFn: () => axios.get(`/api/v1/marketing/u/${encodeURIComponent(token)}`).then((r) => r.data.data),
    retry: false,
  });

export const useUnsubscribe = (token: string) => {
  const qc = useQueryClient();
  return useMutation<{ optedIn: false }, Error, void>({
    mutationFn: () => axios.post(`/api/v1/marketing/u/${encodeURIComponent(token)}`).then((r) => r.data.data),
    onSuccess: (data) => qc.setQueryData(['marketing', 'unsubscribe', token], data),
    onError: (err) => toast.error(errorMessage(err, 'That did not work. Please try again.')),
  });
};

// ── Admin ────────────────────────────────────────────────────────────────────

export const useMarketingIssue = (weekOf: string) =>
  useQuery<MarketingIssue | null>({
    queryKey: ['admin', 'marketing', 'issue', weekOf],
    queryFn: () => api.get(`/api/v1/admin/marketing/issues/${weekOf}`).then((r) => r.data.data),
  });

export const useMarketingHistory = (page: number, limit = 10) =>
  useQuery<{ data: MarketingIssueHistoryRow[]; meta: { total: number; page: number; limit: number; totalPages: number } }>({
    queryKey: ['admin', 'marketing', 'history', page, limit],
    queryFn: () => api.get('/api/v1/admin/marketing/issues', { params: { page, limit } }).then((r) => r.data.data),
    placeholderData: (prev) => prev,
  });

export const useMarketingPreview = (weekOf: string) =>
  useQuery<MarketingIssuePreview>({
    queryKey: ['admin', 'marketing', 'preview', weekOf],
    queryFn: () => api.get(`/api/v1/admin/marketing/issues/${weekOf}/preview`).then((r) => r.data.data),
  });

export const useSaveMarketingIssue = (weekOf: string) => {
  const qc = useQueryClient();
  return useMutation<MarketingIssue, Error, AdminMarketingIssueInput>({
    mutationFn: (body) => api.put(`/api/v1/admin/marketing/issues/${weekOf}`, body).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'marketing'] });
      toast.success('Saved. This is what goes out on Thursday.');
    },
    onError: (err) => toast.error(errorMessage(err, 'The email could not be saved.')),
  });
};

export const useSendMarketingTest = (weekOf: string) =>
  useMutation<{ sentTo: string }, Error, void>({
    mutationFn: () => api.post(`/api/v1/admin/marketing/issues/${weekOf}/test`).then((r) => r.data.data),
    onSuccess: ({ sentTo }) => toast.success(`Test sent to ${sentTo}`),
    onError: (err) => toast.error(errorMessage(err, 'The test email could not be sent.')),
  });

export const useFunnel = (days = 30) =>
  useQuery<FunnelMetrics>({
    queryKey: ['admin', 'funnel', days],
    queryFn: () => api.get('/api/v1/admin/metrics/funnel', { params: { days } }).then((r) => r.data.data),
    staleTime: 5 * 60 * 1000,
  });

// ── The one-time Privacy Policy notice (a service email, not marketing) ──────

const POLICY_NOTICE_KEY = ['admin', 'policy-notice'] as const;

export const usePolicyNotice = () =>
  useQuery<PolicyNoticeStatus>({
    queryKey: POLICY_NOTICE_KEY,
    queryFn: () => api.get('/api/v1/admin/marketing/policy-notice').then((r) => r.data.data),
    // While a send runs, the count moves: refresh it so the card shows progress.
    refetchInterval: (query) => (query.state.data?.running ? 5000 : false),
  });

export const usePolicyNoticePreview = (enabled: boolean) =>
  useQuery<{ subject: string; html: string }>({
    queryKey: [...POLICY_NOTICE_KEY, 'preview'],
    queryFn: () => api.get('/api/v1/admin/marketing/policy-notice/preview').then((r) => r.data.data),
    enabled,
  });

export const useSendPolicyNoticeTest = () =>
  useMutation<{ sentTo: string }, Error, void>({
    mutationFn: () => api.post('/api/v1/admin/marketing/policy-notice/test').then((r) => r.data.data),
    onSuccess: ({ sentTo }) => toast.success(`Test sent to ${sentTo}`),
    onError: (err) => toast.error(errorMessage(err, 'The test email could not be sent.')),
  });

export const useSendPolicyNotice = () => {
  const qc = useQueryClient();
  return useMutation<PolicyNoticeStatus, Error, void>({
    mutationFn: () => api.post('/api/v1/admin/marketing/policy-notice/send').then((r) => r.data.data),
    onSuccess: (data) => {
      qc.setQueryData(POLICY_NOTICE_KEY, data);
      toast.success(`Sending to ${data.remaining} customers. You can leave this page.`);
    },
    onError: (err) => toast.error(errorMessage(err, 'The notice could not be started.')),
  });
};
