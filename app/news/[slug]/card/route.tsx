import { ogCard } from '../../../../components/og';
import { bylineName, sectionLabel } from '@/lib/news/seo';
import { TIME_ZONE } from '@/lib/news/site';
import { loadArticle } from '../load-article';

/**
 * `/news/[slug]/card`: an article's 1200×630 share card, used whenever it
 * has no social image of its own. A route rather than the opengraph-image
 * file convention, which would override the page's metadata: an article with
 * its own image must win. The address carries `?v=` (the last save), so the
 * long cache is safe.
 */

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TIME_ZONE });

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadArticle(slug);
  if (result.kind !== 'found') return new Response('Not found', { status: 404 });

  const { post } = result;
  const image = ogCard({
    eyebrow: ['News', sectionLabel(post)].filter(Boolean).join(' · '),
    title: post.title,
    detail: [bylineName(post), post.publishedAt ? day.format(new Date(post.publishedAt)) : null]
      .filter(Boolean)
      .join(' · '),
  });
  image.headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
  return image;
}
