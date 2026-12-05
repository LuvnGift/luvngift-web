'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { hasInAppHistory } from '@/lib/in-app-history';

/**
 * "Back" that returns to the page the visitor came from (the occasion or home
 * page holding the card they clicked, at the same scroll position). A visitor
 * who landed here directly goes to `fallbackHref` instead of leaving the site.
 * It stays a real link to the fallback, so it works before hydration and for
 * crawlers.
 */
export function BackLink({ fallbackHref, className }: { fallbackHref: string; className?: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallbackHref}
      className={className}
      onClick={(e) => {
        if (!hasInAppHistory()) return;
        e.preventDefault();
        router.back();
      }}
    >
      <ArrowLeft className="h-3.5 w-3.5" /> Back
    </Link>
  );
}
