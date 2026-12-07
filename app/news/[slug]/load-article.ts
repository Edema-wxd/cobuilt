import { cache } from 'react';
import type { EditorPost, RelatedPost } from '@/lib/repositories/news-posts';

/**
 * Server-side load for `/news/[slug]`, shared by the page, its metadata and
 * its card. `cache` makes the three one set of queries per request.
 *
 * It decides the status before anything renders: a live article is found; a
 * former address of a live article moves (308); a draft, a scheduled article,
 * an unknown address or one that could never be a slug is missing (404). The
 * route has no loading.tsx, so nothing streams with a 200 before this runs.
 */

export type LoadResult =
  | { kind: 'found'; post: EditorPost; related: RelatedPost[] }
  | { kind: 'moved'; slug: string }
  | { kind: 'not-found' }
  /** No database, or it is down: the page renders its "couldn't be loaded" state. */
  | { kind: 'unavailable' };

export const loadArticle = cache(async (segment: string): Promise<LoadResult> => {
  const { SLUG_PATTERN } = await import('@/lib/news/post');
  const slug = decodeURIComponent(segment).toLowerCase();
  if (!SLUG_PATTERN.test(slug) || slug.length > 255) return { kind: 'not-found' };

  const posts = await import('@/lib/repositories/news-posts');
  try {
    const post = await posts.findPublic(slug);
    if (post) {
      if (slug !== segment) return { kind: 'moved', slug };
      return { kind: 'found', post, related: await posts.relatedPublic(post) };
    }
    const status = await posts.resolvePublicSlug(slug);
    return status.kind === 'moved' ? { kind: 'moved', slug: status.slug } : { kind: 'not-found' };
  } catch {
    return { kind: 'unavailable' };
  }
});
