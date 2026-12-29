'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { InvoiceDownloadLink } from '@luvngift/shared';
import { api } from '@/lib/api';

/**
 * Downloads an order's invoice PDF. The API mints a short-lived link on our
 * own domain per click (`…/invoice-link`); the PDF is served with an
 * attachment header, so navigating to it downloads the file and the page
 * stays where it is. The storage URL never reaches the browser.
 *
 * `scope` picks the endpoint: the buyer's own order, or any order for admin.
 */
export const useInvoiceDownload = (orderId: string, scope: 'customer' | 'admin') =>
  useMutation({
    mutationFn: async () => {
      const path = scope === 'admin'
        ? `/api/v1/admin/orders/${orderId}/invoice-link`
        : `/api/v1/orders/${orderId}/invoice-link`;
      const res = await api.get(path);
      return res.data.data as InvoiceDownloadLink;
    },
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (err: any) =>
      toast.error(err?.response?.data?.error?.message ?? 'Could not download the invoice. Please try again.'),
  });
