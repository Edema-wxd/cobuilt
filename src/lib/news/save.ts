import type { NextApiResponse } from 'next';
import { invalidatePrefix } from '../cache';
import { badRequest, conflict, forbidden } from '../http/errors';
import { revalidatePages } from '../http/revalidate';
import type { AuthContext } from '../http/route';
import { enqueueSearch } from '../queues';
import * as audit from '../repositories/audit';
import { AUDIT_ACTIONS } from '../repositories/audit';
import * as posts from '../repositories/news-posts';
import type { EditorPost } from '../repositories/news-posts';
import { renderMarkdown } from './markdown';
import { EDITOR_ORDER, firstPostIssue, postFieldsSchema, postSchema, postState } from './post';
import type { PostFields, SavePostBody } from './post';
import { auditPost, passedCount } from './seo';
import { TIME_ZONE, articlePath } from './site';

/**
 * Saving, publishing and unpublishing an article from the console
 * (docs/news-publishing.md §Publishing rules). Server-only: the routes under
 * pages/api/admin/news call these.
 */

const when = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});

export function validateFields(input: unknown, publishing: boolean): PostFields {
  const parsed = postFieldsSchema.safeParse(input);
  if (!parsed.success) throw badRequest(firstPostIssue(parsed.error));
  if (publishing) {
    if (!parsed.data.bodyMd.trim()) throw badRequest('Body: write the article before publishing it.');
    const strict = postSchema.safeParse(parsed.data);
    if (!strict.success) throw badRequest(firstPostIssue(strict.error));
  }
  return parsed.data;
}

/** A field-by-field before and after, with the body summarised by its length. */
function diff(before: PostFields | null, after: PostFields): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const key of EDITOR_ORDER) {
    const was = before ? before[key] : undefined;
    const now = after[key];
    if (JSON.stringify(was) === JSON.stringify(now)) continue;
    changes[key] =
      key === 'bodyMd'
        ? { from: typeof was === 'string' ? `${was.length} characters` : null, to: typeof now === 'string' ? `${now.length} characters` : null }
        : { from: was ?? null, to: now };
  }
  return changes;
}

function message(intent: SavePostBody['intent'], before: EditorPost | null, after: EditorPost): string {
  const state = postState(after.publishedAt);
  const path = articlePath(after.slug);
  if (intent === 'unpublish') return "Unpublished. It is a draft again, and its address shows the site's 404.";
  if (intent === 'publish') {
    if (state === 'scheduled') return `Scheduled. It goes live ${when.format(new Date(after.publishedAt!))}.`;
    const wasLive = before && postState(before.publishedAt) === 'published';
    return wasLive ? `Updated. The live article at ${path} shows the changes.` : `Published. It is live at ${path}.`;
  }
  if (!before) return 'Article created. It is a draft until you publish it.';
  if (state === 'published') return 'Saved. The live article shows the changes.';
  if (state === 'scheduled') return 'Saved. It is still scheduled.';
  return 'Saved.';
}

export interface SaveResponse {
  post: EditorPost;
  message: string;
  revalidated: boolean;
}

export async function saveArticle(input: {
  id: string | null;
  body: SavePostBody;
  auth: AuthContext;
  ip: string | null;
  res: NextApiResponse;
}): Promise<SaveResponse | null> {
  const { body, auth } = input;
  const publishing = body.intent === 'publish';
  if (body.intent !== 'save' && !auth.permissions.has('news:publish')) {
    throw forbidden('Your role can save articles but not publish them.');
  }

  const fields = validateFields(body.post, publishing);
  const options = {
    intent: body.intent,
    publishAt: body.publishAt ? new Date(body.publishAt).toISOString() : null,
    markUpdated: body.markUpdated,
    actorId: auth.userId,
  };

  let result;
  try {
    result = input.id ? await posts.savePost(input.id, fields, options) : await posts.createPost(fields, options);
  } catch (error) {
    if (error instanceof posts.PostConflict) throw conflict(`Address: ${error.message}`);
    throw error;
  }
  if (!result) return null;

  const { post, before, previousSlug } = result;
  const changes = diff(before, post);
  const state = postState(post.publishedAt);

  await audit.record({
    actorId: auth.userId,
    actorEmail: auth.email,
    action: before ? AUDIT_ACTIONS.NEWS_UPDATED : AUDIT_ACTIONS.NEWS_CREATED,
    entityType: 'news_article',
    entityId: post.id,
    changes,
    ipAddress: input.ip,
  });
  if (body.intent !== 'save') {
    await audit.record({
      actorId: auth.userId,
      actorEmail: auth.email,
      action:
        body.intent === 'unpublish'
          ? AUDIT_ACTIONS.NEWS_UNPUBLISHED
          : state === 'scheduled'
            ? AUDIT_ACTIONS.NEWS_SCHEDULED
            : AUDIT_ACTIONS.NEWS_PUBLISHED,
      entityType: 'news_article',
      entityId: post.id,
      changes: { slug: post.slug, publishedAt: post.publishedAt },
      ipAddress: input.ip,
    });
  }

  const revalidated = await afterChange(input.res, post.id, [post.slug, previousSlug]);
  return { post, message: message(body.intent, before, post), revalidated };
}

/** Caches, the search index and the pages that show articles. */
export async function afterChange(
  res: NextApiResponse,
  id: string,
  slugs: (string | null)[],
): Promise<boolean> {
  await Promise.all([invalidatePrefix('news'), enqueueSearch({ action: 'upsert', index: 'news', id })]);
  const paths = ['/news', '/media', '/', ...slugs.filter((slug): slug is string => Boolean(slug)).map(articlePath)];
  return revalidatePages(res, paths);
}

/** A row on the console's list. */
export function listEntry(post: EditorPost) {
  const rendered = renderMarkdown(post.bodyMd);
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    category: post.category,
    state: postState(post.publishedAt),
    publishedAt: post.publishedAt ?? post.heldPublishedAt,
    updatedAt: post.updatedAt,
    words: rendered.words,
    checks: passedCount(auditPost(post, rendered)),
    cmsSource: post.cmsSource,
  };
}
export type NewsListEntry = ReturnType<typeof listEntry>;
