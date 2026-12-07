import { z } from 'zod';
import { createRoute, noContent } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { conflict, notFound } from '@/lib/http/errors';
import { savePostBody } from '@/lib/news/post';
import { afterChange, saveArticle } from '@/lib/news/save';
import * as posts from '@/lib/repositories/news-posts';
import * as audit from '@/lib/repositories/audit';
import { AUDIT_ACTIONS } from '@/lib/repositories/audit';

/**
 * /api/admin/news/[articleId]
 *   GET   : the article as the editor edits it, drafts included
 *   PUT   : save it, and publish, schedule or unpublish it as asked
 *   DELETE: delete a draft; a live article is unpublished first
 */

const params = z.object({ articleId: z.string().uuid() });
const GONE = 'That article no longer exists. It may have been deleted in another tab.';

export default createRoute({
  GET: {
    query: params,
    roles: ['admin', 'editor'],
    permission: 'news:read',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query }) => {
      const post = await posts.getPost(query.articleId);
      if (!post) throw notFound(GONE);
      return post;
    },
  },

  PUT: {
    query: params,
    body: savePostBody,
    roles: ['admin', 'editor'],
    permission: 'news:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query, body, auth, ip, res }) => {
      const saved = await saveArticle({ id: query.articleId, body, auth: auth!, ip, res });
      if (!saved) throw notFound(GONE);
      return saved;
    },
  },

  DELETE: {
    query: params,
    roles: ['admin', 'editor'],
    permission: 'news:delete',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ query, auth, ip, res }) => {
      const existing = await posts.getPost(query.articleId);
      if (!existing) throw notFound(GONE);

      const outcome = await posts.deleteDraft(existing.id);
      if (outcome === 'missing') throw notFound(GONE);
      if (outcome === 'not-draft') throw conflict('Unpublish the article first. Only drafts can be deleted.');

      await audit.record({
        actorId: auth!.userId,
        actorEmail: auth!.email,
        action: AUDIT_ACTIONS.NEWS_DELETED,
        entityType: 'news_article',
        entityId: existing.id,
        changes: { title: existing.title, slug: existing.slug },
        ipAddress: ip,
      });
      await afterChange(res, existing.id, [existing.slug]);
      return noContent();
    },
  },
});
