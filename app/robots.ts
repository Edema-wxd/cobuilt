import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from '@/lib/news/site';

/**
 * `/robots.txt`. The AI crawlers are named with the same disallow list as
 * everyone else: a crawler obeys only the most specific group that names it,
 * so a bare "Allow: /" group for them would open the private paths.
 */
const PRIVATE = ['/admin', '/api/', '/search'];
const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: '/', disallow: PRIVATE },
    ],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
