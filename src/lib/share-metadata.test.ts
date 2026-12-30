import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openGraphFor, SHARE_IMAGE, twitterFor } from './share-metadata';

const APP_DIR = path.resolve(__dirname, '../app');
const ROOT_LAYOUT = path.join(APP_DIR, 'layout.tsx');

/** Every page and layout that can export metadata, except the root layout. */
function metadataFiles(): { file: string; source: string }[] {
  return readdirSync(APP_DIR, { recursive: true, encoding: 'utf-8' })
    .filter((f) => /(^|[\\/])(page|layout)\.tsx$/.test(f))
    .map((f) => path.join(APP_DIR, f))
    .filter((file) => file !== ROOT_LAYOUT)
    .map((file) => ({ file: path.relative(APP_DIR, file), source: readFileSync(file, 'utf-8') }));
}

describe('openGraphFor', () => {
  it('keeps the site-wide image and site name a page would otherwise lose', () => {
    const og = openGraphFor({ title: 'FAQ', url: 'https://www.luvngift.com/faq' });
    expect(og).toMatchObject({ siteName: 'Luvngift', images: [SHARE_IMAGE], title: 'FAQ' });
  });

  it("keeps a page's own image", () => {
    const own = [{ url: 'https://res.cloudinary.com/x/bundle.jpg' }];
    expect(openGraphFor({ title: 'Bundle', images: own }).images).toEqual(own);
  });

  it('falls back to the site image when a page passes images: undefined', () => {
    expect(openGraphFor({ title: 'Bundle', images: undefined }).images).toEqual([SHARE_IMAGE]);
  });
});

describe('twitterFor', () => {
  it('adds the large-image card and the site image', () => {
    expect(twitterFor({ title: 'FAQ' })).toMatchObject({
      card: 'summary_large_image',
      images: [SHARE_IMAGE.url],
    });
  });

  it("keeps a page's own image", () => {
    expect(twitterFor({ title: 'Bundle', images: ['b.jpg'] }).images).toEqual(['b.jpg']);
  });
});

describe('page metadata', () => {
  // Next.js replaces the root layout's openGraph/twitter instead of merging them, so a
  // hand-written block drops the share image. See share-metadata.ts.
  it.each(metadataFiles())('$file builds openGraph and twitter with the helpers', ({ source }) => {
    expect(source).not.toMatch(/\bopenGraph: \{/);
    expect(source).not.toMatch(/\btwitter: \{/);
  });

  // The root layout's title template appends " | Luvngift"; naming the brand again in a
  // plain title shows it twice in search results. Use `title: { absolute: … }` instead.
  it.each(metadataFiles())('$file does not repeat the brand in its title', ({ source }) => {
    expect(source).not.toMatch(/^ {2}title: ['"`][^'"`]*Luvngift/m);
  });
});
