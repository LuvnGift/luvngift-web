'use client';

import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

/**
 * One large photo (4:3, which lines up with the price + items column beside
 * it) and, when there are more, a single row of thumbnails that swap it. The
 * row scrolls sideways past five, so adding photos never makes the column
 * taller. Every photo is server-rendered with its alt text; the first is
 * `priority` because it is the page's largest paint.
 */
export function BundleGallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
        {current ? (
          <Image
            src={current}
            alt={active === 0 ? name : `${name} — photo ${active + 1}`}
            fill
            priority={active === 0}
            sizes="(max-width: 768px) 100vw, 512px"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-5xl">🎁</div>
        )}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img + i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1} of ${images.length}`}
              aria-current={i === active}
              className={cn(
                'relative aspect-square w-[calc((100%-2rem)/5)] shrink-0 overflow-hidden rounded-md bg-muted',
                'ring-offset-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                i === active ? 'ring-2 ring-primary' : 'opacity-70 hover:opacity-100',
              )}
            >
              <Image
                src={img}
                alt={`${name} — photo ${i + 1}`}
                fill
                sizes="100px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
