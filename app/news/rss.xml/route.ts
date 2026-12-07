import { asMarkdown, renderMarkdown } from '@/lib/news/markdown';
import { rssFeed } from '@/lib/news/seo';

/**
 * `/news/rss.xml`: the latest 20 articles, full text. Feed readers,
 * aggregators and AI crawlers quote what they are given. A failed read gives
 * a valid empty feed rather than an error.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  let items: Parameters<typeof rssFeed>[0] = [];
  try {
    const posts = await import('@/lib/repositories/news-posts');
    items = (await posts.listPublic(20)).map((post) => ({
      post,
      html: renderMarkdown(asMarkdown(post.bodyMd)).html,
    }));
  } catch {
    items = [];
  }
  return new Response(rssFeed(items), {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400',
    },
  });
}
