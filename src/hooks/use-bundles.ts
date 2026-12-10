'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Bundle, BundleEditCatalogue, BundleQuote, EditedBundleLine } from '@luvngift/shared';

export const useBundle = (id: string) =>
  useQuery<Bundle>({
    queryKey: ['bundles', id],
    queryFn: () => api.get(`/api/v1/bundles/${id}`).then((r) => r.data.data),
    enabled: !!id,
  });

/**
 * What a customer may add to a bundle, and the most of one item. Loaded only
 * when the editor opens: the bundle page is prerendered and must not fetch
 * this at build. Walks the pages (the API caps a page at 100).
 */
export const useBundleEditCatalogue = (bundleId: string, enabled: boolean) =>
  useQuery<BundleEditCatalogue>({
    queryKey: ['bundles', bundleId, 'edit-catalogue'],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const items: BundleEditCatalogue['items'] = [];
      let maxQuantity = 1;
      for (let page = 1; page <= 20; page++) {
        const { data } = await api.get(`/api/v1/bundles/${bundleId}/edit-catalogue`, { params: { page, limit: 100 } });
        const body = data.data as BundleEditCatalogue & { meta: { totalPages: number } };
        items.push(...body.items);
        maxQuantity = body.maxQuantity;
        if (page >= body.meta.totalPages) break;
      }
      return { items, maxQuantity };
    },
  });

/**
 * The price of an edit. Re-asked as the customer edits (debounced by the
 * caller); the key is the lines, so a repeat edit reuses the answer.
 */
export const useBundleQuote = (bundleId: string, lines: EditedBundleLine[] | null, state?: string) =>
  useQuery<BundleQuote>({
    queryKey: ['bundles', bundleId, 'quote', lines, state ?? null],
    enabled: !!lines && lines.length > 0,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
    retry: false,
    queryFn: () =>
      api.post(`/api/v1/bundles/${bundleId}/quote`, { items: lines, state }).then((r) => r.data.data),
  });
