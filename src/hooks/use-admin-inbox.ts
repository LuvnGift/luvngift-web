'use client';

import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  AdminInboxSection,
  AdminInboxSummary,
  AdminNotificationView,
  PaginatedResponse,
} from '@luvngift/shared';
import { api } from '@/lib/api';
import { useSocket } from '@/lib/socket';

/**
 * The admin inbox: every alert emailed to ops, kept per dashboard section.
 * Counts drive the sidebar and the bell; the list is /admin/notifications.
 * New entries arrive live (`admin:notification` on the admin room); the poll
 * is the backstop for a missed event or a reconnect.
 */

const KEYS = {
  all: ['admin', 'inbox'] as const,
  summary: ['admin', 'inbox', 'summary'] as const,
  list: (q: InboxListQuery) => ['admin', 'inbox', 'list', q] as const,
};

export interface InboxListQuery {
  page: number;
  limit?: number;
  section?: AdminInboxSection;
  unread?: boolean;
}

const EMPTY: AdminInboxSummary = { unread: 0, bySection: {} };

export const useInboxSummary = () =>
  useQuery({
    queryKey: KEYS.summary,
    queryFn: () => api.get('/api/v1/admin/notifications/summary').then((r) => r.data.data as AdminInboxSummary),
    refetchInterval: 2 * 60 * 1000,
    retry: false,
    placeholderData: EMPTY,
  });

export const useInboxList = (q: InboxListQuery) =>
  useQuery({
    queryKey: KEYS.list(q),
    queryFn: () =>
      api
        .get('/api/v1/admin/notifications', {
          params: { page: q.page, limit: q.limit ?? 25, section: q.section, unread: q.unread ? 'true' : undefined },
        })
        .then((r) => r.data.data as PaginatedResponse<AdminNotificationView>),
  });

export const useMarkNotificationRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/admin/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.all }),
  });
};

/** Everything, or one section. Silent: also runs when a section page is opened. */
export const useMarkInboxRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (section?: AdminInboxSection) => api.post('/api/v1/admin/notifications/read', { section }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.all }),
  });
};

/**
 * A new entry: refresh the counts and toast it, with a button to where it
 * leads. Not on the chat page for chat entries, where the conversation shows it.
 */
export function useInboxLive(onOpen: (link: string) => void, pathname: string): void {
  const qc = useQueryClient();
  const socket = useSocket();

  useEffect(() => {
    if (!socket) return;
    const onEntry = (entry: AdminNotificationView) => {
      void qc.invalidateQueries({ queryKey: KEYS.all });
      if (!entry?.title) return;
      if (entry.section === 'chat' && pathname.startsWith('/admin/chat')) return;
      const link = entry.link;
      toast.info(entry.title, {
        duration: 15_000,
        ...(link ? { action: { label: 'Open', onClick: () => onOpen(link) } } : {}),
      });
    };
    socket.on('admin:notification', onEntry);
    return () => {
      socket.off('admin:notification', onEntry);
    };
  }, [socket, qc, onOpen, pathname]);
}
