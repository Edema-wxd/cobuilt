import type { MetadataRoute } from 'next';
import { SERVICES } from './services/services';
import { SITE_ORIGIN } from '@/lib/news/site';

/**
 * `/sitemap.xml`. The fixed pages always; projects, open vacancies and news articles from the
 * database per request. When the database cannot be read, the fixed entries
 * are served on their own rather than an error. Articles that are hidden from
 * search, or that first appeared elsewhere, are left out
 * (docs/news-publishing.md).
 */
export const dynamic = 'force-dynamic';

const STATIC_PATHS: { path: string; priority: number; changeFrequency: 'weekly' | 'monthly' | 'yearly' }[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/services', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/projects', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/passport', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/media', priority: 0.6, changeFrequency: 'weekly' },
  { path: '/gallery', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/videos', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/resources', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/leadership', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/careers', priority: 0.4, changeFrequency: 'monthly' },
  { path: '/faqs', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.7, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/cookies', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/accessibility', priority: 0.2, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    ...STATIC_PATHS.map(({ path, priority, changeFrequency }) => ({
      url: `${SITE_ORIGIN}${path}`,
      changeFrequency,
      priority,
    })),
    ...SERVICES.map((service) => ({
      url: `${SITE_ORIGIN}/services/${service.slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ];

  try {
    const projects = await import('@/lib/repositories/projects');
    for (const slug of await projects.allPublishedSlugs()) {
      entries.push({ url: `${SITE_ORIGIN}/projects/${slug}`, changeFrequency: 'weekly', priority: 0.8 });
    }
  } catch {
    // The fixed entries are still served.
  }

  try {
    // Open vacancies only: a closed one stays readable but is not offered to search.
    const vacancies = await import('@/lib/repositories/vacancies');
    for (const vacancy of await vacancies.listOpen()) {
      entries.push({ url: `${SITE_ORIGIN}/careers/${vacancy.slug}`, changeFrequency: 'weekly', priority: 0.5 });
    }
  } catch {
    // The fixed entries are still served.
  }

  try {
    const posts = await import('@/lib/repositories/news-posts');
    const { isListed } = await import('@/lib/news/seo');
    const { absoluteUrl, articleUrl } = await import('@/lib/news/site');
    const live = (await posts.listPublic(1000)).filter(isListed);
    const modified = (post: (typeof live)[number]) =>
      new Date(post.contentUpdatedAt ?? post.publishedAt ?? post.updatedAt);
    entries.push({
      url: `${SITE_ORIGIN}/news`,
      changeFrequency: 'weekly',
      priority: 0.7,
      ...(live[0] ? { lastModified: modified(live[0]) } : {}),
    });
    for (const post of live) {
      entries.push({
        url: articleUrl(post.slug),
        lastModified: modified(post),
        changeFrequency: 'monthly',
        priority: 0.6,
        ...(post.coverUrl ? { images: [absoluteUrl(post.coverUrl)] } : {}),
      });
    }
  } catch {
    entries.push({ url: `${SITE_ORIGIN}/news`, changeFrequency: 'weekly', priority: 0.7 });
  }

  return entries;
}
