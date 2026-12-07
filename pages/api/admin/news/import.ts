import { z } from 'zod';
import { createRoute } from '@/lib/http/route';
import { RATE_LIMITS } from '@/lib/rateLimit';
import { badRequest } from '@/lib/http/errors';
import {
  FrontmatterError,
  MAX_BULK_BYTES,
  MAX_BULK_FILES,
  MAX_FILE_BYTES,
  importSlug,
  readMarkdownFile,
  titleFromFileName,
} from '@/lib/news/frontmatter';
import { EMPTY_POST, firstPostIssue, postFieldsSchema } from '@/lib/news/post';
import { afterChange } from '@/lib/news/save';
import { articlePath } from '@/lib/news/site';
import * as posts from '@/lib/repositories/news-posts';
import * as audit from '@/lib/repositories/audit';
import { AUDIT_ACTIONS } from '@/lib/repositories/audit';

/**
 * POST /api/admin/news/import: up to ten Markdown files, each made a draft.
 * Imports never publish: a file's date is kept for when an editor publishes
 * it. The browser checks the sizes first; this checks them again.
 */

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

const importBody = z.object({
  files: z
    .array(z.object({ name: z.string().trim().min(1).max(255), text: z.string() }))
    .min(1, 'Choose at least one file.')
    .max(MAX_BULK_FILES, `Import at most ${MAX_BULK_FILES} files at a time.`),
});

export interface ImportOutcome {
  name: string;
  ok: boolean;
  id?: string;
  slug?: string;
  note?: string;
  error?: string;
}

export default createRoute({
  POST: {
    body: importBody,
    roles: ['admin', 'editor'],
    permission: 'news:write',
    rateLimit: RATE_LIMITS.api,
    handler: async ({ body: input, auth, ip, res }) => {
      const body = input as z.infer<typeof importBody>;
      const total = body.files.reduce((sum, file) => sum + Buffer.byteLength(file.text), 0);
      if (total > MAX_BULK_BYTES) {
        throw badRequest(`Import at most ${MAX_BULK_BYTES / 1024} KB at a time. Split the files into smaller batches.`);
      }

      const results: ImportOutcome[] = [];
      for (const file of body.files) {
        if (Buffer.byteLength(file.text) > MAX_FILE_BYTES) {
          results.push({ name: file.name, ok: false, error: `Over ${MAX_FILE_BYTES / 1024} KB.` });
          continue;
        }
        try {
          const read = readMarkdownFile(file.text);
          const title = read.fields.title || titleFromFileName(file.name) || 'Untitled article';
          const wanted = importSlug({ ...read.fields, title }, file.name);
          const parsed = postFieldsSchema.safeParse({ ...EMPTY_POST, ...read.fields, title, slug: wanted });
          if (!parsed.success) throw new FrontmatterError(firstPostIssue(parsed.error));

          let slug: string | null = null;
          for (const candidate of [wanted, ...[2, 3, 4, 5].map((n) => `${wanted}-${n}`)]) {
            if (await posts.slugIsFree(candidate)) {
              slug = candidate;
              break;
            }
          }
          if (!slug) throw new FrontmatterError(`${articlePath(wanted)} and the next four addresses are taken.`);

          const { post } = await posts.createPost(
            { ...parsed.data, slug },
            { intent: 'save', publishAt: read.publishedAt, markUpdated: false, actorId: auth!.userId },
          );
          await audit.record({
            actorId: auth!.userId,
            actorEmail: auth!.email,
            action: AUDIT_ACTIONS.NEWS_IMPORTED,
            entityType: 'news_article',
            entityId: post.id,
            changes: { file: file.name, slug: post.slug, filled: read.filled },
            ipAddress: ip,
          });
          await afterChange(res, post.id, []);
          results.push({
            name: file.name,
            ok: true,
            id: post.id,
            slug,
            note:
              slug === wanted
                ? read.warnings.join(' ') || undefined
                : `${articlePath(wanted)} was taken, so it is at ${articlePath(slug)}.`,
          });
        } catch (error) {
          results.push({
            name: file.name,
            ok: false,
            error:
              error instanceof FrontmatterError || error instanceof posts.PostConflict
                ? error.message
                : 'It could not be saved. Try it again on its own.',
          });
        }
      }

      return { results, imported: results.filter((r) => r.ok).length };
    },
  },
});
