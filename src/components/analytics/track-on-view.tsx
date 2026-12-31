'use client';

import { useEffect, useRef } from 'react';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/**
 * Sends one GA4 event when a (server-rendered) page is shown. Renders nothing,
 * so a prerendered page gains no fetch and no build cost. `track` sends nothing
 * while analytics are not allowed; an event fired before GA4 is ready is lost,
 * which is acceptable for a view.
 */
export function TrackOnView({ event, params }: { event: AnalyticsEvent; params: Record<string, unknown> }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    // A tick later, so the layout's analytics loader has started first.
    const t = window.setTimeout(() => track(event, params), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
