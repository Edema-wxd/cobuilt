import { markdownCopy, canonicalOf } from '@/lib/news/seo';
import { loadArticle } from '../load-article';

/**
 * `/news/[slug].md` (rewritten here by next.config.mjs): the article as plain
 * Markdown, the llms.txt convention. Everything a model would quote and none
 * of the page chrome. Never indexed, so it cannot compete with the page.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadArticle(slug);

  if (result.kind === 'unavailable') {
    return new Response('The article could not be loaded just now.', {
      status: 503,
      headers: { 'Retry-After': '60', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (result.kind === 'moved') {
    return new Response(null, { status: 308, headers: { Location: `/news/${result.slug}.md` } });
  }
  if (result.kind !== 'found') return new Response('Not found', { status: 404 });

  return new Response(markdownCopy(result.post), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'X-Robots-Tag': 'noindex',
      Link: `<${canonicalOf(result.post)}>; rel="canonical"`,
      'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400',
    },
  });
}
