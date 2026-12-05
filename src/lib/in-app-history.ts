'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Whether the visitor reached the current page from another page of this site
 * in this tab. Module state, so it resets on a full page load (a visitor
 * landing from Google or a shared link) and survives client navigations.
 * `history.length` cannot answer this: it counts other sites' pages too, so
 * `router.back()` would send a visitor from a search result back to Google.
 */
let pagesSeen = 0;
let lastPath: string | null = null;

export function hasInAppHistory(): boolean {
  return pagesSeen > 1;
}

/** Mount once, in the root providers. Counts distinct pages (strict-mode safe). */
export function useTrackInAppHistory(): void {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === lastPath) return;
    lastPath = pathname;
    pagesSeen += 1;
  }, [pathname]);
}
