import { createRoute, created } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { savePostBody } from '@/lib/news/post';
import { listEntry, saveArticle } from '@/lib/news/save';
import * as posts from '@/lib/repositories/news-posts';

/**
 * /api/admin/news
 *   GET : every article, drafts included, with its state, length and how
 *          many of the checklist's checks it passes
 *   POST: create an article: `{ post, intent, publishAt, markUpdated }`
 *
 * See docs/news-publishing.md. The public reads stay at /api/news.
 */
export default createRoute({
  GET: {
    roles: ['admin', 'editor'],
    permission: 'news:read',
    rateLimit: RATE_LIMITS.api,
    handler: async () => ({ results: (await posts.listForAdmin()).map(listEntry) }),
  },

  POST: {
    body: savePostBody,
    roles: ['admin', 'editor'],
    permission: 'news:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ body, auth, ip, res }) =>
      created(await saveArticle({ id: null, body, auth: auth!, ip, res })),
  },
});
