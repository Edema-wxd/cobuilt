import { SERVICES } from '../services/services';
import { NEWS_PATH, SITE_NAME, SITE_ORIGIN, articleUrl } from '@/lib/news/site';

/**
 * `/llms.txt`: the site in brief for language models, with the latest news
 * articles linked to their plain-Markdown copies. Served without the news
 * section when the database cannot be read.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const lines = [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_NAME} develops residential and mixed-use real estate in Nigeria, and publishes each development’s progress in a Project Passport™.`,
    '',
    '## Services',
    '',
    ...SERVICES.map((service) => `- [${service.title}](${SITE_ORIGIN}/services/${service.slug}): ${service.summary}`),
    '',
    '## Pages',
    '',
    `- [Projects](${SITE_ORIGIN}/projects): developments delivered, under way and planned`,
    `- [Project Passport™](${SITE_ORIGIN}/passport): how each development’s progress is recorded`,
    `- [About](${SITE_ORIGIN}/about)`,
    `- [FAQs](${SITE_ORIGIN}/faqs)`,
    `- [Contact](${SITE_ORIGIN}/contact)`,
  ];

  try {
    const posts = await import('@/lib/repositories/news-posts');
    const { isListed, searchDescription } = await import('@/lib/news/seo');
    const live = (await posts.listPublic(40)).filter(isListed).slice(0, 20);
    if (live.length) {
      lines.push(
        '',
        '## News',
        '',
        `Project updates and insight from the ${SITE_NAME} team. Each link is the article as plain Markdown; the page itself is the same address without .md.`,
        '',
        ...live.map((post) => {
          const description = searchDescription(post);
          return `- [${post.title}](${articleUrl(post.slug)}.md)${description ? `: ${description}` : ''}`;
        }),
      );
    }
  } catch {
    // Served without the news section.
  }

  lines.push('', '## Contact', '', `- Website: ${SITE_ORIGIN}`, `- News: ${SITE_ORIGIN}${NEWS_PATH}`, '');

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400',
    },
  });
}
