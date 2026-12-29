'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import type { OrderConversation, StaffPermission } from '@luvngift/shared';
import type { CatalogueImportReport, CatalogueImportRow } from '@luvngift/shared';
import type { AdminItemCategory, BoxCatalogueItem, CreateItemCategoryInput, ItemCategoryIcon, UpdateItemCategoryInput } from '@luvngift/shared';
import type { AdminSale, CheckSaleInput, CreateSaleInput, SaleCheckResult, SaleStatus, UpdateSaleInput } from '@luvngift/shared';
import type { AdminReview, AdminReviewStatusInput, PaginatedResponse, ReviewStatus } from '@luvngift/shared';

import type { OrderListParams, OrderTab } from '@/lib/admin-order-tabs';
import type { PlanKind, SubscriptionInterval as Interval } from '@luvngift/shared';
import type { input } from 'zod';
import type { BundleEditRules, BundleLine, BundlePricingBody, CreateJobInput, CreateRoadmapItemInput, IssueRefundInput, PlanContentsInput, PlanPricingInput as SharedPlanPricingInput, UpdatePlanInput, createItemSchema, createJobSchema, createPlanSchema, createVendorSchema } from '@luvngift/shared';
// The pricing responses are declared once, in @luvngift/shared, and the API
// builds them from the same declarations.
import type {
  BundlePricingPreview,
  PricedCurrency,
  PricingPreview,
  StackQuote,
  StackSplit,
  SubscriptionRules,
} from '@luvngift/shared';

/** The body of PATCH /admin/users/:id/role (shared `updateUserAccessSchema`). */
export type UserAccessChange =
  | { role: 'CUSTOMER' | 'ADMIN' }
  | { role: 'STAFF'; permissions: StaffPermission[]; title: string };
export type { BundlePricingPreview, PricedCurrency, PricingPreview, StackQuote, StackSplit, SubscriptionRules };

// ---------- Metrics ----------
export const useAdminMetrics = () =>
  useQuery({
    queryKey: ['admin', 'metrics'],
    queryFn: () => api.get('/api/v1/admin/metrics').then((r) => r.data.data),
    refetchInterval: 30_000,
  });

// ---------- Orders ----------
export interface AdminOrderList {
  data: any[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  /** Orders per tab for the current search — drives the tab bar's counts. */
  counts: Record<OrderTab, number>;
}

/**
 * Filtered on the server: the list is paginated, so filtering in the browser
 * would only ever see the current page. Keeps the previous result on screen
 * while a new tab loads, so switching tabs doesn't flash a spinner.
 */
export const useAdminOrders = ({ tab, q, sort, page, customised }: OrderListParams, limit = 20) =>
  useQuery<AdminOrderList>({
    queryKey: ['admin', 'orders', 'list', { tab, q, sort, page, limit, customised }],
    queryFn: () =>
      api
        .get('/api/v1/admin/orders', {
          params: { tab, q: q || undefined, sort, page, limit, customised: customised ? 'true' : undefined },
        })
        .then((r) => r.data.data),
    placeholderData: (prev) => prev,
  });

export const useAdminOrder = (id: string | null) =>
  useQuery({
    queryKey: ['admin', 'orders', id],
    queryFn: () => api.get(`/api/v1/admin/orders/${id}`).then((r) => r.data.data),
    enabled: !!id,
  });

export const useDeleteOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/admin/orders/${id}`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: ['admin', 'metrics'] });
      toast.success('Order deleted');
    },
    onError: () => toast.error('Failed to delete order'),
  });
};

export const useUpdateOrderStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, adminNotes }: { id: string; status: string; adminNotes?: string }) =>
      api.patch(`/api/v1/admin/orders/${id}/status`, { status, adminNotes }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: ['admin', 'metrics'] });
      // Cancelling revokes the vendor link, so the panel must re-read it.
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-link'] });
      toast.success('Order status updated');
    },
    // The API explains a refusal (e.g. a custom order not yet paid) — show it.
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update status'),
  });
};

/** POST /admin/orders/:id/refund: the shared body plus which order. */
export type RefundOrderInput = IssueRefundInput & { id: string };

export const useRefundOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: RefundOrderInput) =>
      api.post(`/api/v1/admin/orders/${id}/refund`, body).then((r) => r.data.data),
    onSuccess: (result: { isFull?: boolean; status?: string }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: ['admin', 'metrics'] });
      // A full refund revokes the vendor link too.
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-link'] });
      const what = result?.isFull === false ? 'Partial refund' : 'Refund';
      toast.success(result?.status === 'pending' ? `${what} sent — Stripe is processing it` : `${what} processed`);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Refund failed'),
  });
};

/**
 * Logs a customer's refund request (from email or chat) against the order. That
 * starts the Refund Policy's 5-business-day clock; the daily check alerts if it
 * runs out. Closing the request stops the clock when no refund is due.
 */
export const useRefundRequest = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note, close }: { id: string; note?: string; close?: boolean }) =>
      api
        .post(`/api/v1/admin/orders/${id}/refund-request${close ? '/close' : ''}`, { note })
        .then((r) => r.data.data),
    onSuccess: (_data, { close }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      toast.success(close ? 'Refund request closed' : 'Refund request logged');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not update the request'),
  });
};

/**
 * Result of asking Stripe for the true payment status of every PENDING order.
 *
 * Recovers orders stranded by the old webhook, which discarded Stripe retries
 * older than 5 minutes: the card was charged but the order never left PENDING,
 * so the buyer got no confirmation and no invoice.
 */
export interface ReconcileResult {
  scanned: number;
  recovered: string[];
  stillUnpaid: string[];
  /** Orders whose PaymentIntent exists only in Stripe test mode — unrecoverable. */
  testMode: string[];
  failed: { orderId: string; reason: string }[];
  dryRun: boolean;
}

export const useReconcilePayments = () => {
  const qc = useQueryClient();
  return useMutation<ReconcileResult, unknown, { dryRun: boolean }>({
    mutationFn: ({ dryRun }) =>
      api
        .post('/api/v1/admin/orders/reconcile-payments', null, { params: { dryRun } })
        .then((r) => r.data.data),
    onSuccess: (result) => {
      if (result.dryRun) return; // The dialog reports a preview; a toast would duplicate it.
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: ['admin', 'metrics'] });
      toast.success(
        result.recovered.length
          ? `Recovered ${result.recovered.length} paid order${result.recovered.length === 1 ? '' : 's'}`
          : 'No stranded orders found',
      );
    },
    onError: () => toast.error('Could not reconcile payments'),
  });
};

export const useCancelTestModeOrders = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderIds: string[]) =>
      api
        .post('/api/v1/admin/orders/cancel-test-mode', { orderIds })
        .then((r) => r.data.data as { cancelled: string[] }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: ['admin', 'metrics'] });
      toast.success(
        `Cancelled ${result.cancelled.length} test-mode order${result.cancelled.length === 1 ? '' : 's'}`,
      );
    },
    onError: () => toast.error('Could not cancel test-mode orders'),
  });
};

// ---------- Users ----------
export const useAdminUsers = (
  page = 1,
  limit = 20,
  opts: { search?: string; includeDeactivated?: boolean } = {},
) =>
  useQuery({
    queryKey: ['admin', 'users', page, limit, opts.search ?? '', opts.includeDeactivated ?? false],
    queryFn: () =>
      api
        .get('/api/v1/admin/users', {
          params: {
            page,
            limit,
            ...(opts.search ? { search: opts.search } : {}),
            ...(opts.includeDeactivated ? { includeDeactivated: 'true' } : {}),
          },
        })
        .then((r) => r.data.data),
    placeholderData: (prev: unknown) => prev,
  });

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  role?: 'ADMIN' | 'CUSTOMER' | 'STAFF';
  emailVerified: boolean;
  twoFactorEnabled?: boolean;
  staffPermissions?: StaffPermission[];
  staffTitle?: string | null;
  createdAt: string;
}

export const useAdmins = () =>
  useQuery<AdminUser[]>({
    queryKey: ['admin', 'admins'],
    queryFn: () => api.get('/api/v1/admin/users/admins').then((r) => r.data.data),
  });

/**
 * Exact-match lookup for the grant-admin flow. Not a search box — it is
 * admin-only and exact on purpose, so it cannot be used to enumerate customers.
 */
export const useLookupUserByEmail = () =>
  useMutation<AdminUser, any, string>({
    mutationFn: (email: string) =>
      api
        .get('/api/v1/admin/users/lookup', { params: { email } })
        .then((r) => r.data.data),
  });

/**
 * Grant admin or staff access, or return an account to CUSTOMER.
 *
 * The API refuses self-demotion and removing the last admin; both would lock
 * everyone out of the dashboard. Surface its message rather than a generic one,
 * because the reason is the useful part.
 */
export const useUpdateUserRole = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...access }: { id: string } & UserAccessChange) =>
      api.patch(`/api/v1/admin/users/${id}/role`, access).then((r) => r.data.data),
    onSuccess: (user) => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      qc.invalidateQueries({ queryKey: ['admin', 'admins'] });
      const message =
        user.role === 'ADMIN' ? `${user.username} is now an admin`
        : user.role === 'STAFF' ? `${user.username} now has staff access as ${user.staffTitle}`
        : `${user.username} no longer has team access`;
      toast.success(message);
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not change that user’s access'),
  });
};

export const useReactivateUser = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.patch(`/api/v1/admin/users/${id}/reactivate`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      toast.success('User reactivated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not reactivate that user'),
  });
};

export interface AuditEntry {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  summary: string;
  createdAt: string;
}

export const useAuditLog = (page = 1, limit = 50) =>
  useQuery({
    queryKey: ['admin', 'audit', page, limit],
    queryFn: () =>
      api.get('/api/v1/admin/audit', { params: { page, limit } }).then((r) => r.data.data),
  });

export const useDeactivateUser = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.patch(`/api/v1/admin/users/${id}/deactivate`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      toast.success('User deactivated');
    },
    // The API refuses to deactivate an admin account; say why rather than
    // failing silently.
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not deactivate that user'),
  });
};

// ---------- Chat support ----------
export const useEscalatedSessions = () =>
  useQuery({
    queryKey: ['admin', 'chat', 'sessions'],
    // Paginated server-side; the panel shows the newest page of open escalations.
    queryFn: () =>
      api
        .get('/api/v1/admin/chat/sessions', { params: { page: 1, limit: 50 } })
        .then((r) => r.data.data.data),
    refetchInterval: 15_000,
  });

export const useReplyToSession = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      api.post(`/api/v1/admin/chat/sessions/${id}/reply`, { content }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'chat', 'sessions'] });
    },
  });
};

export const useResolveSession = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post(`/api/v1/admin/chat/sessions/${id}/resolve`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'chat', 'sessions'] });
      toast.success('Session resolved');
    },
  });
};

// ---------- Occasions ----------
export const useAdminOccasions = (page = 1, limit = 20, search = '') =>
  useQuery({
    queryKey: ['admin', 'occasions', page, limit, search],
    queryFn: () =>
      api
        .get('/api/v1/admin/occasions', { params: { page, limit, search: search || undefined } })
        .then((r) => r.data.data),
    // Keep the table up while the next page or search loads, so the search box keeps focus.
    placeholderData: (prev) => prev,
  });

export const useAllOccasions = () =>
  useQuery({
    queryKey: ['admin', 'occasions', 'all'],
    queryFn: () =>
      api.get('/api/v1/occasions').then((r) => r.data.data),
  });

interface OccasionContentInput {
  seoIntro?: string;
  highlights?: string[];
  faqs?: { question: string; answer: string }[];
}

export const useCreateOccasion = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; description: string; image?: string } & OccasionContentInput) =>
      api.post('/api/v1/admin/occasions', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'occasions'] });
      qc.invalidateQueries({ queryKey: ['occasions'] });
      toast.success('Occasion created');
    },
  });
};

export const useUpdateOccasion = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; description?: string; image?: string; isActive?: boolean } & OccasionContentInput) =>
      api.patch(`/api/v1/admin/occasions/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'occasions'] });
      qc.invalidateQueries({ queryKey: ['occasions'] });
      toast.success('Occasion updated');
    },
  });
};

export const useDeleteOccasion = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete(`/api/v1/admin/occasions/${id}`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'occasions'] });
      qc.invalidateQueries({ queryKey: ['occasions'] });
      toast.success('Occasion deleted');
    },
  });
};

// ---------- Bundles ----------
/** Every bundle, page by page: for pickers that must offer all of them. */
export const useAllAdminBundles = () =>
  useQuery({
    queryKey: ['admin', 'bundles', 'all'],
    queryFn: async () => {
      const all: any[] = [];
      for (let page = 1; page <= 50; page++) {
        const { data, meta } = (await api.get('/api/v1/admin/bundles', { params: { page, limit: 100 } })).data.data;
        all.push(...data);
        if (page >= meta.totalPages) break;
      }
      return all;
    },
  });

export const useAdminBundles = (page = 1, limit = 20, search = '') =>
  useQuery({
    queryKey: ['admin', 'bundles', page, limit, search],
    queryFn: () =>
      api
        .get('/api/v1/admin/bundles', { params: { page, limit, search: search || undefined } })
        .then((r) => r.data.data),
    // Keep the table up while the next page or search loads, so the search box keeps focus.
    placeholderData: (prev) => prev,
  });

export const useCreateBundle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      occasionId: string;
      name: string;
      description: string;
      /** The cost stack; the goods line is the catalogue cost of `items`, worked out by the API. */
      packagingNgn: number;
      platformPercent: number;
      estimatedDeliveryDays: number;
      images: string[];
      items: BundleLine[];
      seoBody?: string;
      faqs?: { question: string; answer: string }[];
    }) => api.post('/api/v1/admin/bundles', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'bundles'] });
      toast.success('Bundle created');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message ?? 'Failed to create bundle');
    },
  });
};

export const useUpdateBundle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: {
      id: string;
      occasionId?: string;
      name?: string;
      description?: string;
      estimatedDeliveryDays?: number;
      images?: string[];
      items?: BundleLine[];
      isActive?: boolean;
      seoBody?: string;
      faqs?: { question: string; answer: string }[];
    }) => api.patch(`/api/v1/admin/bundles/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'bundles'] });
      toast.success('Bundle updated');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update bundle');
    },
  });
};

/** The API's body (bundlePricingSchema in @luvngift/shared). */
export type BundlePricingInput = BundlePricingBody;

/** A mutation rather than a query: it runs on demand as admin edits. */
export const useBundlePricingPreview = () =>
  useMutation({
    mutationFn: ({ bundleId, ...input }: BundlePricingInput & { bundleId?: string }) =>
      api
        .post(
          bundleId ? `/api/v1/admin/bundles/${bundleId}/pricing-preview` : '/api/v1/admin/bundles/pricing-preview',
          input,
        )
        .then((r) => r.data.data as BundlePricingPreview),
  });

export const usePublishBundlePricing = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ bundleId, ...input }: BundlePricingInput & { bundleId: string }) =>
      api.post(`/api/v1/admin/bundles/${bundleId}/pricing`, input).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'bundles'] });
      toast.success('Price published. It applies from the next checkout.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not publish the price'),
  });
};

export const useDeleteBundle = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete(`/api/v1/admin/bundles/${id}`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'bundles'] });
      toast.success('Bundle deleted');
    },
  });
};

// ---------- Reviews ----------
// Moderation only: a review is rejected on a permitted ground, never for a low rating.
const reviewError = (err: any, fallback: string) =>
  toast.error(err?.response?.data?.error?.message ?? fallback);

export const useAdminReviews = (status: ReviewStatus, page = 1) =>
  useQuery<PaginatedResponse<AdminReview>>({
    queryKey: ['admin', 'reviews', status, page],
    queryFn: () =>
      api.get('/api/v1/admin/reviews', { params: { status, page, limit: 20 } }).then((r) => r.data.data),
  });

function useReviewMutation<V extends { id: string }>(
  path: string,
  body: (vars: V) => object,
  success: string,
) {
  const qc = useQueryClient();
  return useMutation<AdminReview, Error, V>({
    mutationFn: (vars) => api.patch(`/api/v1/admin/reviews/${vars.id}/${path}`, body(vars)).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'reviews'] });
      toast.success(success);
    },
    onError: (err) => reviewError(err, 'The review could not be updated.'),
  });
}

export const useSetReviewStatus = () =>
  useReviewMutation<{ id: string } & AdminReviewStatusInput>(
    'status',
    ({ id: _id, ...body }) => body,
    'Review updated',
  );

export const useSetReviewReply = () =>
  useReviewMutation<{ id: string; reply: string | null }>('reply', ({ reply }) => ({ reply }), 'Reply saved');

export const useSetReviewFeatured = () =>
  useReviewMutation<{ id: string; featured: boolean }>(
    'featured',
    ({ featured }) => ({ featured }),
    'Home page updated',
  );

// ---------- Vendor assignment ----------
export const useAssignVendor = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, vendorId }: { orderId: string; vendorId: string }) =>
      api.patch(`/api/v1/admin/orders/${orderId}/vendor`, { vendorId }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
      toast.success('Vendor assigned — they will be notified by email and SMS');
    },
    // The API explains WHY it refused (e.g. a custom order not yet accepted or
    // paid), and that reason is the whole point — don't swap it for a generic one.
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to assign vendor'),
  });
};

// ---------- Custom gift requests ----------

export const useAdminOrderConversation = (orderId: string, enabled = true) =>
  useQuery<OrderConversation>({
    queryKey: ['admin', 'orders', orderId, 'conversation'],
    queryFn: () =>
      api.get(`/api/v1/admin/orders/${orderId}/conversation`).then((r) => r.data.data),
    enabled: !!orderId && enabled,
  });

export const useAdminSendOrderMessage = (orderId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api.post(`/api/v1/admin/orders/${orderId}/messages`, { body }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders', orderId, 'conversation'] });
      toast.success('Sent — the customer has been emailed');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Message could not be sent'),
  });
};

export const useSendQuote = (orderId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (quote: { subtotal: number; scope: string; note?: string; isFinal: boolean }) =>
      api.post(`/api/v1/admin/orders/${orderId}/quotes`, quote).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      toast.success('Quote sent — the customer has been emailed');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message ?? 'Quote could not be sent');
      qc.invalidateQueries({ queryKey: ['admin', 'orders', orderId, 'conversation'] });
    },
  });
};

// ---------- Vendor status link ----------

export interface VendorLinkState {
  assigned: boolean;
  vendor?: { id: string; name: string };
  /** Cancelled or refunded: the link was cancelled and the vendor told to stop. */
  closed?: boolean;
  link: {
    issuedAt: string;
    expiresAt: string;
    lastUsedAt: string | null;
    expired: boolean;
    vendorEmail: string;
    vendorPhone: string;
  } | null;
}

/**
 * Describes the order's vendor link. There is no URL in this response and
 * there cannot be — the API stores only a hash of the token, so a link is
 * unrecoverable once it has been sent. `lastUsedAt === null` is the useful
 * signal: the vendor has never opened the work.
 */
export const useVendorLink = (orderId: string, enabled = true) =>
  useQuery<VendorLinkState>({
    queryKey: ['admin', 'vendor-link', orderId],
    queryFn: () =>
      api.get(`/api/v1/admin/orders/${orderId}/vendor-link`).then((r) => r.data.data),
    enabled: enabled && !!orderId,
    // Cheap and the whole point is freshness — an admin opens this panel
    // precisely to find out whether the vendor has looked yet.
    staleTime: 0,
  });

/**
 * Replaces the link. `notify: true` re-sends it by email and SMS; `false`
 * returns a copyable URL for pasting into WhatsApp. Either way the previous
 * link stops working immediately, so this is never a silent operation.
 */
export const useReissueVendorLink = (orderId: string) => {
  const qc = useQueryClient();
  return useMutation<{ sent: boolean; url: string | null }, unknown, { notify: boolean }>({
    mutationFn: ({ notify }) =>
      api
        .post(`/api/v1/admin/orders/${orderId}/vendor-link`, { notify })
        .then((r) => r.data.data),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-link', orderId] });
      if (data.sent) toast.success('Link resent to the vendor by email and SMS');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not issue a new link'),
  });
};

// ---------- Vendors ----------
/** The API's body (createVendorSchema in @luvngift/shared). */
export type VendorInput = input<typeof createVendorSchema>;

export type VendorStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const useVendors = (
  page = 1,
  limit = 20,
  search = '',
  includeInactive = false,
  status?: VendorStatus,
) =>
  useQuery({
    queryKey: ['admin', 'vendors', page, limit, search, includeInactive, status],
    queryFn: () =>
      api
        .get('/api/v1/vendors', {
          params: { page, limit, search: search || undefined, includeInactive, status },
        })
        .then((r) => r.data.data),
    // Keep the rows up while the next page or search loads.
    placeholderData: (prev) => prev,
  });

export const useVendor = (id: string | null) =>
  useQuery({
    queryKey: ['admin', 'vendors', id],
    queryFn: () => api.get(`/api/v1/vendors/${id}`).then((r) => r.data.data),
    enabled: !!id,
  });

export const useVendorOrders = (vendorId: string | null, page = 1) =>
  useQuery({
    queryKey: ['admin', 'vendors', vendorId, 'orders', page],
    queryFn: () =>
      api.get(`/api/v1/vendors/${vendorId}/orders`, { params: { page } }).then((r) => r.data.data),
    enabled: !!vendorId,
  });

export const useCreateVendor = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: VendorInput) =>
      api.post('/api/v1/vendors', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
      toast.success('Vendor created');
    },
    onError: () => toast.error('Failed to create vendor'),
  });
};

export const useUpdateVendor = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<VendorInput> & { id: string; totpCode?: string }) =>
      api.patch(`/api/v1/vendors/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
      qc.invalidateQueries({ queryKey: ['admin', 'partner'] });
      toast.success('Vendor updated');
    },
    // Show the API's reason: a wrong 2FA code or 2FA not set up must be readable.
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Failed to update vendor'),
  });
};

export const useSetVendorActive = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive, reason }: { id: string; isActive: boolean; reason?: string }) =>
      api.patch(`/api/v1/vendors/${id}/active`, { isActive, reason }).then((r) => r.data.data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
      toast.success(vars.isActive ? 'Vendor reactivated — they have been notified' : 'Vendor deactivated — they have been notified');
    },
    onError: () => toast.error('Failed to update vendor status'),
  });
};

export const useSetVendorStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      api.patch(`/api/v1/vendors/${id}/status`, { status }).then((r) => r.data.data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendors'] });
      toast.success(vars.status === 'APPROVED' ? 'Vendor approved' : 'Application rejected');
    },
    onError: () => toast.error('Failed to update application'),
  });
};

// ---------- Roadmap ----------
export type RoadmapStatus = 'PLANNED' | 'IN_PROGRESS' | 'LAUNCHED';

/** The API's body (createRoadmapItemSchema in @luvngift/shared). */
export type RoadmapItemInput = CreateRoadmapItemInput;

// ─── Delivery proof & substitutions ───────────────────────────────────────────

export const useAttachDeliveryProof = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, file, note }: { orderId: string; file: File; note?: string }) => {
      const form = new FormData();
      form.append('photo', file);
      if (note) form.append('note', note);
      return api
        .post(`/api/v1/admin/orders/${orderId}/delivery-proof`, form)
        .then((r) => r.data.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'order'] });
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      toast.success('Delivery proof saved — order marked delivered');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to upload photo'),
  });
};

/** Emails the buyer the review request now (once per order; the API enforces it). */
export const useAskForReview = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) =>
      api.post(`/api/v1/admin/orders/${orderId}/review-request`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      toast.success('Review request sent to the customer');
    },
    // The API names why it was refused (already asked, already reviewed, ...).
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to send the review request'),
  });
};

export interface SubstitutionRecord {
  orderItemId: string;
  deliveredName?: string;
  substitutedForName?: string;
  substitutionReason?: string;
  isOmitted?: boolean;
}

export const useRecordSubstitutions = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, items }: { orderId: string; items: SubstitutionRecord[] }) =>
      api.post(`/api/v1/admin/orders/${orderId}/substitutions`, { items }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'order'] });
      toast.success('Substitutions recorded — customer notified');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to record substitutions'),
  });
};

// ─── Subscription plans ───────────────────────────────────────────────────────

export type PlanInterval = Interval;

/** How a plan is priced. Prices are derived from these, never entered. */
/** One line of a curated box (planContentsSchema in @luvngift/shared). */
export type PlanContentLine = PlanContentsInput[number];

export type { PlanKind } from '@luvngift/shared';

/** The API's body (planPricingSchema in @luvngift/shared). */
export type PlanPricingInput = SharedPlanPricingInput;

/** A plan's details as the update endpoint takes them (updatePlanSchema in @luvngift/shared). */
export type PlanDetailsInput = UpdatePlanInput;

/** The create body (createPlanSchema in @luvngift/shared). */
export type PlanInput = input<typeof createPlanSchema>;

export interface PlanPrice {
  id: string;
  interval: PlanInterval;
  currency: PricedCurrency;
  amount: number;
  usdRate: number | null;
  /** Legacy (markup-priced) plans: the markup it earns at today's rates. */
  liveMarkupBps: number | null;
  /** Cost-stack plans: the platform share it earns at today's rates. */
  livePlatformBps?: number | null;
  /** ANNUAL: `amount` is a year of deliveries at this cadence. */
  billing?: 'PER_DELIVERY' | 'ANNUAL';
  discountBps?: number | null;
  /** ANNUAL: the platform share one delivery keeps once the discount is off. */
  keptAfterDiscountBps?: number | null;
}

/** What POST /admin/subscription-plans/:id/basket-reprice reports. */
export interface BasketRepriceReport {
  dryRun: boolean;
  checked: number;
  unchanged: number;
  alreadyScheduled: number;
  /** Baskets holding an item that can no longer be costed. */
  needsAttention: string[];
  changes: { subscriptionId: string; currency: string; oldAmount: number; newAmount: number; effectiveAt: string }[];
}

/**
 * Reprices every basket on a plan at today's catalogue cost and rate. Run with
 * `dryRun` first to show what would change; the real run schedules each change
 * (an increase after the notice period) and emails each subscriber.
 */
export const useRepriceBaskets = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, dryRun }: { planId: string; dryRun: boolean }) =>
      api
        .post(`/api/v1/admin/subscription-plans/${planId}/basket-reprice`, { dryRun })
        .then((r) => r.data.data as BasketRepriceReport),
    onSuccess: (report) => {
      if (report.dryRun) return;
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      toast.success(`${report.changes.length} basket price change${report.changes.length === 1 ? '' : 's'} scheduled; each subscriber emailed.`);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not reprice baskets'),
  });
};

/** What PUT /admin/subscription-plans/:id/contents reports back. */
export interface PlanContentsResult {
  contentsCostNgn: number;
  publishedGoodsNgn: number | null;
  needsRepublish: boolean;
  applied: number;
  overridden: string[];
  undeliverableStates: string[];
}

/**
 * Changes what a curated plan delivers. Every live subscriber's box changes
 * with it and each is emailed the reason; the price does not change.
 */
export const useSetPlanContents = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, ...body }: { planId: string; contents: PlanContentLine[]; reason: string }) =>
      api
        .put(`/api/v1/admin/subscription-plans/${planId}/contents`, body)
        .then((r) => r.data.data as PlanContentsResult),
    onSuccess: ({ applied }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      qc.invalidateQueries({ queryKey: ['subscriptions', 'plans'] });
      toast.success(`Box updated for ${applied} subscriber${applied === 1 ? '' : 's'}; each has been emailed.`);
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not change the box'),
  });
};

export const useAdminPlans = (page = 1, limit = 50) =>
  useQuery({
    queryKey: ['admin', 'subscription-plans', page, limit],
    queryFn: () =>
      api
        .get('/api/v1/admin/subscription-plans', { params: { page, limit } })
        .then((r) => r.data.data),
  });

/**
 * Creating or publishing a plan makes one Stripe price per cadence, currency
 * and billing (up to 18), so it can outlast the default 20s. A timeout there
 * told admin "Failed" for a plan the API went on to create.
 */
const PLAN_PUBLISH_TIMEOUT_MS = 90_000;

/** No response at all: the server may still have finished the work. */
const planNoAnswer = (what: string) =>
  `No answer from the server. It may still have ${what}: check the plans list before trying again.`;

export const useCreatePlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PlanInput) =>
      api
        .post('/api/v1/admin/subscription-plans', data, { timeout: PLAN_PUBLISH_TIMEOUT_MS })
        .then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      qc.invalidateQueries({ queryKey: ['subscriptions', 'plans'] });
      toast.success('Plan created — Stripe product and prices set up');
    },
    onError: (err: any) => {
      // Refresh either way, so a plan created despite the error shows up.
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      toast.error(err?.response?.data?.error?.message ?? planNoAnswer('created the plan'));
    },
  });
};

/**
 * Works out the prices a sourcing amount and markup would publish, without
 * publishing. A mutation rather than a query: it runs on demand as admin edits.
 */
export const usePlanPricingPreview = () =>
  useMutation({
    mutationFn: ({ planId, ...input }: PlanPricingInput & { planId?: string }) =>
      api
        .post(
          planId
            ? `/api/v1/admin/subscription-plans/${planId}/pricing-preview`
            : '/api/v1/admin/subscription-plans/pricing-preview',
          input,
        )
        .then((r) => r.data.data as PricingPreview),
  });

export const usePublishPlanPricing = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, ...input }: PlanPricingInput & { planId: string }) =>
      api
        .post(`/api/v1/admin/subscription-plans/${planId}/pricing`, input, {
          timeout: PLAN_PUBLISH_TIMEOUT_MS,
        })
        .then((r) => r.data.data as { created: number; scheduled: number }),
    onSuccess: ({ created, scheduled }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      qc.invalidateQueries({ queryKey: ['admin', 'price-changes'] });
      qc.invalidateQueries({ queryKey: ['subscriptions', 'plans'] });
      toast.success(
        `Pricing published: ${created} new price${created === 1 ? '' : 's'}, ${scheduled} change${scheduled === 1 ? '' : 's'} scheduled.`,
      );
    },
    onError: (err: any) => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      toast.error(err?.response?.data?.error?.message ?? planNoAnswer('published the pricing'));
    },
  });
};

export const useUpdatePlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<PlanDetailsInput> & { id: string }) =>
      api.patch(`/api/v1/admin/subscription-plans/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      qc.invalidateQueries({ queryKey: ['subscriptions', 'plans'] });
      toast.success('Plan updated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update plan'),
  });
};

export const useDeletePlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete(`/api/v1/admin/subscription-plans/${id}`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      qc.invalidateQueries({ queryKey: ['subscriptions', 'plans'] });
      toast.success('Plan deleted');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not delete the plan'),
  });
};

export type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'PAST_DUE' | 'CANCELLED';
export type SubscriberCounts = Record<SubscriptionStatus, number>;

// ─── Subscriptions (admin, on behalf of the subscriber) ──────────────────────

export interface AdminSubscriptionRow {
  id: string;
  status: SubscriptionStatus;
  interval: PlanInterval;
  currency: string;
  amount: number | null;
  skipNextCycle: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  /** First charge of a subscription booked to start later; null once charging or if it started at once. */
  startsAt?: string | null;
  /** Per delivery, or paid a year at a time. */
  billing?: 'PER_DELIVERY' | 'ANNUAL';
  createdAt: string;
  user: { id: string; email: string; firstName: string | null; lastName: string | null };
  plan: { id: string; name: string; isActive: boolean; kind?: PlanKind };
  vendor: { id: string; name: string; isActive: boolean; status: string } | null;
  address: { recipientName: string; city: string; state: string };
  _count: { items: number; orders: number };
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminSubscriptionFilters {
  page?: number;
  limit?: number;
  status?: SubscriptionStatus;
  planId?: string;
  /** A vendor id, or 'none'. */
  vendorId?: string;
  q?: string;
  billing?: 'PER_DELIVERY' | 'ANNUAL';
  kind?: PlanKind;
  /** Only subscriptions whose first charge is still to come. */
  notStarted?: boolean;
}

/** Headline counts across all subscriptions, whatever the filters. */
export interface AdminSubscriptionSummary {
  active: number;
  pastDue: number;
  paused: number;
  notStarted: number;
  ending: number;
  annual: number;
}

export interface AdminSubscriptionCycle {
  id: string;
  status: string;
  total: number;
  currency: string;
  isFlagged: boolean;
  createdAt: string;
  preferredDeliveryDate: string | null;
  deliveryProofAt: string | null;
  vendor: { id: string; name: string } | null;
  payment: { status: string; refundAmount: number | null } | null;
}

export interface AdminSubscriptionDetail extends Omit<AdminSubscriptionRow, 'user' | 'vendor' | 'address' | '_count'> {
  stripeSubscriptionId: string | null;
  pausedAt: string | null;
  cancelledAt: string | null;
  substitutionPreference: string;
  plan: AdminSubscriptionRow['plan'] & { slotCount: number };
  user: AdminSubscriptionRow['user'] & { phone: string | null };
  vendor: (NonNullable<AdminSubscriptionRow['vendor']> & { phone: string }) | null;
  address: {
    recipientName: string;
    recipientPhone: string;
    street: string;
    city: string;
    state: string;
    dietaryFlags: string[];
    dietaryNotes: string | null;
  };
  items: { id: string; quantity: number; customItem: { id: string; name: string; category: string; isActive: boolean } }[];
  orders: AdminSubscriptionCycle[];
  _count: { orders: number };
  nextCycle: {
    billsAt: string | null;
    deliveryFrom: string | null;
    boxWarning: string | null;
    standingVendorAssignable: boolean;
  };
  /** Per delivery, or paid a year at a time. */
  billing?: 'PER_DELIVERY' | 'ANNUAL';
  /** ANNUAL: the paid years, newest first. */
  terms?: {
    id: string;
    deliveries: number;
    deliveriesMade: number;
    nextDueAt: string | null;
    startedAt: string;
    amountPaid: number;
    cancelledAt: string | null;
    refundAmount: number | null;
  }[];
  /** ANNUAL: what cancelling now would refund; null once the year is fully delivered. */
  annualCancelQuote?: {
    feePercent: number;
    undelivered: number;
    undeliveredValue: number;
    fee: number;
    clawback: number;
    refund: number;
  } | null;
}

export type AdminSubscriptionAction = 'SKIP' | 'UNSKIP' | 'PAUSE' | 'RESUME' | 'CANCEL' | 'UNCANCEL';

export const useAdminSubscriptions = (filters: AdminSubscriptionFilters) =>
  useQuery<{ data: AdminSubscriptionRow[]; meta: PaginationMeta; summary?: AdminSubscriptionSummary }>({
    queryKey: ['admin', 'subscriptions', filters],
    queryFn: () => api.get('/api/v1/admin/subscriptions', { params: filters }).then((r) => r.data.data),
    placeholderData: (prev) => prev,
  });

export const useAdminSubscription = (id?: string) =>
  useQuery<AdminSubscriptionDetail>({
    queryKey: ['admin', 'subscription', id],
    queryFn: () => api.get(`/api/v1/admin/subscriptions/${id}`).then((r) => r.data.data),
    enabled: Boolean(id),
  });

const invalidateSubscription = (qc: ReturnType<typeof useQueryClient>, id: string) => {
  qc.setQueryData(['admin', 'subscription', id], undefined);
  qc.invalidateQueries({ queryKey: ['admin', 'subscription', id] });
  qc.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
  qc.invalidateQueries({ queryKey: ['admin', 'fulfilment'] });
};

/** Reason required; audited; the subscriber is emailed what changed and why. */
export const useAdminSubscriptionAction = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; action: AdminSubscriptionAction; reason: string }) =>
      api.post(`/api/v1/admin/subscriptions/${id}/actions`, body).then((r) => r.data.data),
    onSuccess: (_d, vars) => {
      invalidateSubscription(qc, vars.id);
      toast.success('Done. The subscriber has been emailed.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not change the subscription'),
  });
};

/** Who future cycles go to automatically. Null clears it. Audited; no email. */
export const useSetStandingVendor = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; vendorId: string | null; reason: string }) =>
      api.put(`/api/v1/admin/subscriptions/${id}/vendor`, body).then((r) => r.data.data),
    onSuccess: (_d, vars) => {
      invalidateSubscription(qc, vars.id);
      toast.success('Standing vendor updated. The vendors involved have been told by email and SMS.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not change the vendor'),
  });
};

// ─── Fulfilment board ────────────────────────────────────────────────────────

export type FulfilmentProblemKind =
  | 'AWAITING_VENDOR'
  | 'BOX_HELD'
  | 'LINK_UNOPENED'
  | 'PAST_DUE'
  | 'BOX_WILL_HOLD'
  | 'VENDOR_UNAVAILABLE'
  | 'NO_STANDING_VENDOR';

/** What sort of order a problem is about; null for a forecast (no order yet). */
export type FulfilmentOrderKind = 'BUNDLE' | 'CUSTOM' | 'SUBSCRIPTION';

export interface ShoppingLine {
  name: string;
  quantity: number;
  /** Not linked to a catalogue item (an older bundle line, or a substitution). */
  unlinked?: boolean;
}

export interface FulfilmentBoard {
  days: number;
  generatedAt: string;
  upcoming: {
    subscriptionId: string;
    subscriber: string;
    planName: string;
    recipientName: string;
    destination: string;
    /** When the delivery order is made: the charge, or (paidAhead) a paid year's next delivery. */
    billsAt: string;
    /** The next delivery of a year already paid: nothing is charged at billsAt. */
    paidAhead: boolean;
    deliveryFrom: string;
    dietaryFlags: string[];
    vendor: { id: string; name: string } | null;
    vendorAssignable: boolean;
    boxWarning: string | null;
    items: ShoppingLine[];
  }[];
  /** Partners with work. Work with no partner is under problems instead. */
  vendors: {
    vendor: { id: string; name: string };
    upcomingCycles: number;
    /** Accepted orders, custom gifts included. */
    openOrders: number;
    /** Custom gifts are bought from the agreed brief, so their lines are not in the list. */
    customGifts: number;
    shoppingList: ShoppingLine[];
  }[];
  problems: {
    kind: FulfilmentProblemKind;
    orderKind: FulfilmentOrderKind | null;
    subscriptionId: string | null;
    orderId: string | null;
    reference: string | null;
    detail: string;
    since: string;
  }[];
}

export const useFulfilmentBoard = (days: number) =>
  useQuery<FulfilmentBoard>({
    queryKey: ['admin', 'fulfilment', days],
    queryFn: () => api.get('/api/v1/admin/fulfilment', { params: { days } }).then((r) => r.data.data),
    placeholderData: (prev) => prev,
  });

// ─── A subscriber's box (admin edit) ─────────────────────────────────────────

export interface AdminSubscriptionBox {
  subscription: {
    id: string;
    status: string;
    planName: string;
    /** CURATED: an edit gives this subscriber a box of their own. */
    planKind?: 'ALLOWANCE' | 'CURATED' | 'BASKET';
    /** Set once a curated subscriber has their own box; plan changes no longer reach it. */
    boxOverriddenAt?: string | null;
    slotCount: number;
    recipientState: string;
    dietaryFlags: string[];
    dietaryNotes: string | null;
  };
  items: { customItemId: string; name: string; quantity: number }[];
  catalogue: BoxCatalogueItem[];
  minFillPercent: number;
}

export const useAdminSubscriptionBox = (subscriptionId?: string) =>
  useQuery<AdminSubscriptionBox>({
    queryKey: ['admin', 'subscription-box', subscriptionId],
    queryFn: () => api.get(`/api/v1/admin/subscriptions/${subscriptionId}/box`).then((r) => r.data.data),
    enabled: Boolean(subscriptionId),
  });

/** Reason required; audited; the subscriber is emailed the new box and the reason. */
export const useUpdateAdminSubscriptionBox = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      subscriptionId,
      ...body
    }: {
      subscriptionId: string;
      items: { customItemId: string; quantity: number }[];
      reason: string;
      applyToOrderId?: string;
    }) => api.put(`/api/v1/admin/subscriptions/${subscriptionId}/items`, body).then((r) => r.data.data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-box', vars.subscriptionId] });
      qc.invalidateQueries({ queryKey: ['admin', 'subscription', vars.subscriptionId] });
      qc.invalidateQueries({ queryKey: ['admin', 'fulfilment'] });
      if (vars.applyToOrderId) qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      toast.success('Box updated. The subscriber has been emailed.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not update the box'),
  });
};

// ─── Scheduled subscription price changes ────────────────────────────────────

export interface PriceChange {
  id: string;
  priceId: string;
  oldAmount: number;
  newAmount: number;
  effectiveAt: string;
  appliedAt: string | null;
  cancelledAt: string | null;
  createdByEmail: string | null;
  createdAt: string;
  price: { interval: Interval; currency: string };
}

export const usePlanPriceChanges = (planId: string) =>
  useQuery<PriceChange[]>({
    queryKey: ['admin', 'price-changes', planId],
    queryFn: () =>
      api.get(`/api/v1/admin/subscription-plans/${planId}/price-changes`).then((r) => r.data.data),
  });

export const useCancelPriceChange = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (changeId: string) =>
      api.post(`/api/v1/admin/subscription-price-changes/${changeId}/cancel`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'price-changes'] });
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      qc.invalidateQueries({ queryKey: ['subscriptions', 'plans'] });
      toast.success('Price change cancelled. Notified subscribers will be told.');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Could not cancel the change'),
  });
};

// ─── Subscription catalogue items ─────────────────────────────────────────────

/** The API's body (createItemSchema in @luvngift/shared). */
export type CatalogueItemInput = input<typeof createItemSchema>;

// ─── Catalogue categories (box-picker aisles) ────────────────────────────────

export type { ItemCategoryIcon };
export type ItemCategory = AdminItemCategory;

const CATEGORIES_KEY = ['admin', 'item-categories'];

const invalidateCatalogue = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: CATEGORIES_KEY });
  // Item rows carry the category name, so a rename or a move changes them too.
  qc.invalidateQueries({ queryKey: ['admin', 'catalogue-items'] });
};

const apiError = (err: any, fallback: string) => toast.error(err?.response?.data?.error?.message ?? fallback);

export const useAdminItemCategories = () =>
  useQuery<ItemCategory[]>({
    queryKey: CATEGORIES_KEY,
    queryFn: () =>
      api.get('/api/v1/admin/item-categories', { params: { page: 1, limit: 100 } }).then((r) => r.data.data.data),
  });

export const useCreateItemCategory = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateItemCategoryInput) =>
      api.post('/api/v1/admin/item-categories', data).then((r) => r.data.data as ItemCategory),
    onSuccess: (c) => {
      invalidateCatalogue(qc);
      toast.success(`Added "${c.name}"`);
    },
    onError: (err) => apiError(err, 'Failed to add category'),
  });
};

export const useUpdateItemCategory = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: UpdateItemCategoryInput & { id: string }) =>
      api.patch(`/api/v1/admin/item-categories/${id}`, data).then((r) => r.data.data),
    onSuccess: () => invalidateCatalogue(qc),
    onError: (err) => apiError(err, 'Failed to update category'),
  });
};

export const useReorderItemCategories = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.put('/api/v1/admin/item-categories/order', { ids }),
    onSuccess: () => invalidateCatalogue(qc),
    onError: (err) => {
      apiError(err, 'Failed to reorder categories');
      invalidateCatalogue(qc);
    },
  });
};

export const useDeleteItemCategory = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, moveToId }: { id: string; moveToId?: string }) =>
      api
        .delete(`/api/v1/admin/item-categories/${id}`, { params: moveToId ? { moveToId } : undefined })
        .then((r) => r.data.data as { moved: number }),
    onSuccess: ({ moved }) => {
      invalidateCatalogue(qc);
      toast.success(moved ? `Category deleted. ${moved} item${moved === 1 ? '' : 's'} moved.` : 'Category deleted');
    },
    onError: (err) => apiError(err, 'Failed to delete category'),
  });
};

export const useAdminCatalogueItems = (page = 1, limit = 50) =>
  useQuery({
    queryKey: ['admin', 'catalogue-items', page, limit],
    queryFn: () =>
      api.get('/api/v1/admin/catalogue-items', { params: { page, limit } }).then((r) => r.data.data),
  });

/** A catalogue row as admin sees it, with its naira cost. */
export interface AdminCatalogueItem {
  id: string;
  name: string;
  description: string | null;
  category: string;
  /** Null for an item saved before categories were managed: it must be re-filed. */
  categoryId: string | null;
  price: number;
  currency: string;
  stock: number;
  isActive: boolean;
  availableStates: string[];
}

/**
 * Every catalogue item, for picking a curated box. The list endpoint caps a
 * page at 100, so this walks the pages rather than silently showing only the
 * first hundred.
 */
export const useAllCatalogueItems = () =>
  useQuery<AdminCatalogueItem[]>({
    queryKey: ['admin', 'catalogue-items', 'all'],
    queryFn: async () => {
      const all: AdminCatalogueItem[] = [];
      for (let page = 1; page <= 50; page++) {
        const { data, meta } = (
          await api.get('/api/v1/admin/catalogue-items', { params: { page, limit: 100 } })
        ).data.data;
        all.push(...data);
        if (page >= meta.totalPages) break;
      }
      return all;
    },
  });

export const useCreateCatalogueItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CatalogueItemInput) =>
      api.post('/api/v1/admin/catalogue-items', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'catalogue-items'] });
      toast.success('Item added to the catalogue');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to create item'),
  });
};

export const useUpdateCatalogueItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: CatalogueItemInput & { id: string }) =>
      api.patch(`/api/v1/admin/catalogue-items/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'catalogue-items'] });
      toast.success('Item updated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update item'),
  });
};

/** Hides an item from new boxes and bundles; history keeps it. Reversible from Edit. */
export const useDeactivateCatalogueItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.patch(`/api/v1/admin/catalogue-items/${id}`, { isActive: false }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'catalogue-items'] });
      toast.success('Item deactivated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to deactivate item'),
  });
};

/**
 * Removes an item for good. The API refuses (409 ITEM_IN_USE, saying where it
 * is used) unless nothing has ever used it; its message is shown as is.
 */
export const useDeleteCatalogueItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete(`/api/v1/admin/catalogue-items/${id}`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'catalogue-items'] });
      toast.success('Item deleted');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to delete item', { duration: 8000 }),
  });
};

/**
 * A spreadsheet import. `dryRun` previews (nothing is written); applying
 * writes every row or none. Errors are shown in the import dialog, not toasted.
 */
export const useImportCatalogue = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rows, dryRun }: { rows: CatalogueImportRow[]; dryRun: boolean }) =>
      api
        .post('/api/v1/admin/catalogue-items/import', { rows }, { params: { dryRun: String(dryRun) } })
        .then((r) => r.data.data as CatalogueImportReport),
    onSuccess: (report) => {
      if (report.applied) qc.invalidateQueries({ queryKey: ['admin', 'catalogue-items'] });
    },
  });
};

export const useAdminRoadmap = (page = 1, limit = 50) =>
  useQuery({
    queryKey: ['admin', 'roadmap', page, limit],
    queryFn: () =>
      api.get('/api/v1/admin/roadmap', { params: { page, limit } }).then((r) => r.data.data),
  });

export const useCreateRoadmapItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: RoadmapItemInput) =>
      api.post('/api/v1/admin/roadmap', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'roadmap'] });
      qc.invalidateQueries({ queryKey: ['roadmap'] });
      toast.success('Roadmap item created');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to create item'),
  });
};

export const useUpdateRoadmapItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: RoadmapItemInput & { id: string }) =>
      api.patch(`/api/v1/admin/roadmap/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'roadmap'] });
      qc.invalidateQueries({ queryKey: ['roadmap'] });
      toast.success('Roadmap item updated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update item'),
  });
};

export const useDeleteRoadmapItem = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete(`/api/v1/admin/roadmap/${id}`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'roadmap'] });
      qc.invalidateQueries({ queryKey: ['roadmap'] });
      toast.success('Roadmap item deleted');
    },
  });
};

// ---------- Careers (jobs) ----------
export type JobEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'REMOTE';
export type JobStatus = 'OPEN' | 'CLOSED';
export type ApplicationStatus = 'NEW' | 'REVIEWING' | 'INTERVIEW' | 'REJECTED' | 'HIRED';

/** The API's body (createJobSchema in @luvngift/shared). */
export type JobInput = CreateJobInput;

export const useAdminJobs = (page = 1, limit = 20) =>
  useQuery({
    queryKey: ['admin', 'jobs', page, limit],
    queryFn: () =>
      api.get('/api/v1/admin/jobs', { params: { page, limit } }).then((r) => r.data.data),
  });

export const useCreateJob = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: JobInput) => api.post('/api/v1/admin/jobs', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      toast.success('Job posted');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Failed to post job'),
  });
};

export const useUpdateJob = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: JobInput & { id: string }) =>
      api.patch(`/api/v1/admin/jobs/${id}`, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      toast.success('Job updated');
    },
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'Failed to update job'),
  });
};

export const useDeleteJob = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/admin/jobs/${id}`).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'jobs'] });
      toast.success('Job removed');
    },
  });
};

export const useJobApplications = (page = 1, limit = 20, jobId?: string) =>
  useQuery({
    queryKey: ['admin', 'jobs', 'applications', page, limit, jobId ?? null],
    queryFn: () =>
      api
        .get('/api/v1/admin/jobs/applications', { params: { page, limit, jobId: jobId || undefined } })
        .then((r) => r.data.data),
  });

export const useUpdateApplicationStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) =>
      api.patch(`/api/v1/admin/jobs/applications/${id}/status`, { status }).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'jobs', 'applications'] });
      toast.success('Application updated');
    },
  });
};

// ---------- Exchange rate settings ----------
export interface ExchangeRateSettings {
  GBP: number;
  CAD: number;
  /** ₦ per US$. Null when neither an admin rate nor the live feed has one. */
  NGN: number | null;
  sources: { GBP: 'admin' | 'live'; CAD: 'admin' | 'live'; NGN: 'admin' | 'live' };
}

export const useAdminExchangeRates = () =>
  useQuery<ExchangeRateSettings>({
    queryKey: ['admin', 'settings', 'exchange-rates'],
    queryFn: () => api.get('/api/v1/admin/settings/exchange-rates').then((r) => r.data.data),
  });

export interface DeliveryWindowSettings {
  leadDays: number;
  windowDays: number;
  defaults: { leadDays: number; windowDays: number };
}

export const useDeliveryWindow = () =>
  useQuery<DeliveryWindowSettings>({
    queryKey: ['admin', 'settings', 'delivery-window'],
    queryFn: () => api.get('/api/v1/admin/settings/delivery-window').then((r) => r.data.data),
  });

export const useUpdateDeliveryWindow = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { leadDays: number; windowDays: number }) =>
      api.put('/api/v1/admin/settings/delivery-window', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'settings', 'delivery-window'] });
      toast.success('Delivery window updated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update delivery window'),
  });
};

export const useSubscriptionRules = () =>
  useQuery<SubscriptionRules & { defaults: SubscriptionRules }>({
    queryKey: ['admin', 'settings', 'subscription-rules'],
    queryFn: () => api.get('/api/v1/admin/settings/subscription-rules').then((r) => r.data.data),
  });

export const useUpdateSubscriptionRules = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: SubscriptionRules) =>
      api.put('/api/v1/admin/settings/subscription-rules', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'settings', 'subscription-rules'] });
      // The plans list compares live markups against the tolerance.
      qc.invalidateQueries({ queryKey: ['admin', 'subscription-plans'] });
      toast.success('Subscription rules updated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update subscription rules'),
  });
};

export const useBundleEditRules = () =>
  useQuery<BundleEditRules & { defaults: BundleEditRules }>({
    queryKey: ['admin', 'settings', 'bundle-edit-rules'],
    queryFn: () => api.get('/api/v1/admin/settings/bundle-edit-rules').then((r) => r.data.data),
  });

export const useUpdateBundleEditRules = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: BundleEditRules) =>
      api.put('/api/v1/admin/settings/bundle-edit-rules', data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'settings', 'bundle-edit-rules'] });
      toast.success('Bundle editing updated');
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Failed to update bundle editing'),
  });
};

export const useUpdateExchangeRates = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rates: { GBP?: number | null; CAD?: number | null; NGN?: number | null }) =>
      api.put('/api/v1/admin/settings/exchange-rates', rates).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'settings', 'exchange-rates'] });
      qc.invalidateQueries({ queryKey: ['exchange-rates'] });
      toast.success('Exchange rates updated');
    },
    onError: () => toast.error('Failed to update exchange rates'),
  });
};

// ─── Maintenance (daily automated tasks) ──────────────────────────────────────

export type MaintenanceTask =
  | 'retention:sweep'
  | 'subscriptions:apply-price-changes'
  | 'refunds:timeliness'
  | 'subscriptions:margin-check'
  | 'bundles:margin-check'
  | 'vendors:weekly-digest'
  | 'subscriptions:first-charge-reminders'
  | 'points:expiry-reminders'
  | 'subscriptions:annual-deliveries'
  | 'reviews:request-emails'
  | 'marketing:weekly-bundles'
  | 'ops:follow-up-digest'
  | 'payments:record-settlement'
  | 'sales:transitions';

export interface MaintenanceTaskStatus {
  task: MaintenanceTask;
  schedule: string;
  nextRunAt: string | null;
  lastRun: { finishedAt: string; ok: boolean; result: unknown; error: string | null } | null;
}

export const useMaintenanceStatus = () =>
  useQuery<{ redisAvailable: boolean; tasks: MaintenanceTaskStatus[] }>({
    queryKey: ['admin', 'maintenance'],
    queryFn: () => api.get('/api/v1/admin/maintenance').then((r) => r.data.data),
  });

/** Runs a task now. `dryRun` (retention only) counts without deleting. */
export const useRunMaintenance = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ task, dryRun }: { task: MaintenanceTask; dryRun?: boolean }) =>
      api
        .post(`/api/v1/admin/maintenance/${encodeURIComponent(task)}/run`, null, { params: dryRun ? { dryRun: 'true' } : {} })
        .then(
          (r) =>
            r.data.data as {
              task: MaintenanceTask;
              dryRun: boolean;
              ranAt: string;
              /** A long task (the weekly email) is queued, not run in the request. */
              queued?: boolean;
              alreadyQueued?: boolean;
              result: unknown;
            },
        ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'maintenance'] }),
    onError: (err: any) => toast.error(err?.response?.data?.error?.message ?? 'The task failed'),
  });
};

// ─── Bundle sales ────────────────────────────────────────────────────────────

const SALES_KEY = ['admin', 'sales'];

/** A sale changes what every bundle list and page shows. */
const invalidateSales = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: SALES_KEY });
  qc.invalidateQueries({ queryKey: ['admin', 'bundles'] });
};

export const useAdminSales = (status?: SaleStatus, page = 1) =>
  useQuery<{ data: AdminSale[]; meta: { total: number; totalPages: number } }>({
    queryKey: [...SALES_KEY, 'list', status ?? 'all', page],
    queryFn: () =>
      api.get('/api/v1/admin/sales', { params: { status, page, limit: 20 } }).then((r) => r.data.data),
  });

export const useAdminSale = (id?: string | null) =>
  useQuery<AdminSale>({
    queryKey: [...SALES_KEY, 'detail', id],
    queryFn: () => api.get(`/api/v1/admin/sales/${id}`).then((r) => r.data.data),
    enabled: !!id,
  });

/** What a sale would do (sale prices and refusals), before it is saved. */
export const useCheckSale = () =>
  useMutation({
    mutationFn: (input: CheckSaleInput) =>
      api.post('/api/v1/admin/sales/check', input).then((r) => r.data.data as SaleCheckResult),
  });

export const useCreateSale = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSaleInput) => api.post('/api/v1/admin/sales', input).then((r) => r.data.data as AdminSale),
    onSuccess: (sale) => {
      invalidateSales(qc);
      toast.success(`"${sale.name}" saved`);
    },
    onError: (err) => apiError(err, 'Could not save the sale'),
  });
};

/** Terms and bundles in one go: the terms first, then the list, each checked by the API. */
export const useUpdateSale = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, terms, bundleIds }: { id: string; terms?: UpdateSaleInput; bundleIds?: string[] }) => {
      if (terms && Object.keys(terms).length) await api.patch(`/api/v1/admin/sales/${id}`, terms);
      if (bundleIds) await api.put(`/api/v1/admin/sales/${id}/bundles`, { bundleIds });
      return api.get(`/api/v1/admin/sales/${id}`).then((r) => r.data.data as AdminSale);
    },
    onSuccess: (sale) => {
      invalidateSales(qc);
      toast.success(`"${sale.name}" saved`);
    },
    onError: (err) => {
      invalidateSales(qc);
      apiError(err, 'Could not save the sale');
    },
  });
};

export const useEndSale = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/admin/sales/${id}/end`).then((r) => r.data.data as AdminSale),
    onSuccess: (sale) => {
      invalidateSales(qc);
      toast.success(`"${sale.name}" has ended`);
    },
    onError: (err) => apiError(err, 'Could not end the sale'),
  });
};

export const useDeleteSale = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/admin/sales/${id}`),
    onSuccess: () => {
      invalidateSales(qc);
      toast.success('Sale deleted');
    },
    onError: (err) => apiError(err, 'Could not delete the sale'),
  });
};
