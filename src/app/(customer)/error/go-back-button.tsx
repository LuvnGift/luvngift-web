'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

/** Back to where the person came from (usually the order page), or home if this page was opened directly. */
export function GoBackButton() {
  const router = useRouter();
  return (
    <Button
      variant="outline"
      onClick={() => (window.history.length > 1 ? router.back() : router.push('/'))}
    >
      Go back
    </Button>
  );
}
