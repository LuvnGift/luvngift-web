'use client';

import { useQuery } from '@tanstack/react-query';
import type { TrafficReport } from '@luvngift/shared';
import { api } from '@/lib/api';

/** Admin → Sources: where visitors, sign-ups and paying customers came from. */
export const useTrafficReport = (days: number) =>
  useQuery<TrafficReport>({
    queryKey: ['admin', 'traffic', days],
    queryFn: () => api.get('/api/v1/admin/traffic/sources', { params: { days } }).then((r) => r.data.data),
    placeholderData: (previous) => previous,
  });
