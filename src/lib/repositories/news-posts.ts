import type { PoolClient } from 'pg';
import { query, queryOne, transaction, isPgError, PG_ERROR } from '../db';
import { normalizeNewsCategory } from '../news-categories';
import type { FaqItem, PostFields, PostIntent, SourceItem, StepItem } from '../news/post';
import type { PostRecord } from '../news/seo';
import { articlePath } from '../news/site';

/**
 * The article editor's persistence (docs/news-publishing.md): one article at
 * a time, as the editor, the public article page and the machine-readable
 * copies see it.
 *
 * The public predicate is the one every other reader of `news_articles` uses:
 * `deleted_at IS NULL AND published_at IS NOT NULL AND published_at <= NOW()`.
 * A future date is a schedule, which goes live on its own. Unpublishing moves
 * the date to `held_published_at`, so the article leaves every list at once
 * and keeps its date for when it goes out again.
 */

export const LIVE = `n.deleted_at IS NULL AND n.published_at IS NOT NULL AND n.published_at <= NOW()`;

const COLUMNS = `
  n.id, n.slug, n.title, n.excerpt, n.content, n.meta_title, n.meta_description,
  n.focus_keyword, n.keywords, n.canonical_url, n.noindex, n.og_title, n.og_description,
  n.og_image_url, n.featured_image_url, n.cover_alt, n.answer, n.takeaways, n.faq, n.steps,
  n.sources, n.about, n.author_name, n.author_role, n.author_url, n.category, n.tags,
  n.published_at, n.held_published_at, n.ever_published, n.content_updated_at,
  n.created_at, n.updated_at, n.cms_source, u.full_name AS account_name
`;
const FROM = `FROM news_articles n LEFT JOIN users u ON u.id = n.author_id`;

export interface PostRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  meta_title: string | null;
  meta_description: string | null;
  focus_keyword: string | null;
  keywords: string[];
  canonical_url: string | null;
  noindex: boolean;
  og_title: string | null;
  og_description: string | null;
  og_image_url: string | null;
  featured_image_url: string | null;
  cover_alt: string | null;
  answer: string | null;
  takeaways: string[];
  faq: FaqItem[];
  steps: StepItem[];
  sources: SourceItem[];
  about: string[];
  author_name: string | null;
  author_role: string | null;
  author_url: string | null;
  category: string | null;
  tags: string[];
  published_at: Date | null;
  held_published_at: Date | null;
  ever_published: boolean;
  content_updated_at: Date | null;
  created_at: Date;
  updated_at: Date;
  cms_source: string | null;
  account_name: string | null;
}

/** An article as the console's editor receives it. */
export interface EditorPost extends PostRecord {
  /** The date a draft will publish with: its held or imported date. */
  heldPublishedAt: string | null;
  everPublished: boolean;
  createdAt: string;
  cmsSource: string | null;
}

const iso = (date: Date | null) => (date ? new Date(date).toISOString() : null);

export function fieldsOf(row: PostRow): PostFields {
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt ?? '',
    bodyMd: row.content ?? '',
    seoTitle: row.meta_title ?? '',
    metaDescription: row.meta_description ?? '',
    focusKeyword: row.focus_keyword ?? '',
    keywords: row.keywords ?? [],
    canonicalUrl: row.canonical_url ?? '',
    noindex: row.noindex,
    ogTitle: row.og_title ?? '',
    ogDescription: row.og_description ?? '',
    ogImageUrl: row.og_image_url ?? '',
    coverUrl: row.featured_image_url ?? '',
    coverAlt: row.cover_alt ?? '',
    answer: row.answer ?? '',
    takeaways: row.takeaways ?? [],
    faq: (row.faq ?? []).map((item) => ({ q: item.q ?? '', a: item.a ?? '' })),
    steps: (row.steps ?? []).map((item) => ({ name: item.name ?? '', text: item.text ?? '' })),
    sources: (row.sources ?? []).map((item) => ({
      title: item.title ?? '',
      url: item.url ?? '',
      publisher: item.publisher ?? '',
    })),
    about: row.about ?? [],
    authorName: row.author_name ?? '',
    authorRole: row.author_role ?? '',
    authorUrl: row.author_url ?? '',
    category: normalizeNewsCategory(row.category) ?? '',
    tags: row.tags ?? [],
  };
}

export function recordOf(row: PostRow): EditorPost {
  return {
    ...fieldsOf(row),
    id: row.id,
    publishedAt: iso(row.published_at),
    heldPublishedAt: iso(row.held_published_at),
    everPublished: row.ever_published,
    contentUpdatedAt: iso(row.content_updated_at),
    updatedAt: iso(row.updated_at)!,
    createdAt: iso(row.created_at)!,
    accountName: row.account_name ?? '',
    cmsSource: row.cms_source,
  };
}

/** Any article not deleted, drafts included. */
export async function getPost(id: string): Promise<EditorPost | null> {
  const row = await queryOne<PostRow>(`SELECT ${COLUMNS} ${FROM} WHERE n.id = $1 AND n.deleted_at IS NULL`, [id]);
  return row ? recordOf(row) : null;
}

/** A live article by its current address. */
export async function findPublic(slug: string): Promise<EditorPost | null> {
  const row = await queryOne<PostRow>(`SELECT ${COLUMNS} ${FROM} WHERE n.slug = $1 AND ${LIVE}`, [slug]);
  return row ? recordOf(row) : null;
}

export type SlugStatus = { kind: 'live' } | { kind: 'moved'; slug: string } | { kind: 'missing' };

/** One query: is the address live, or a former address of a live article? */
export async function resolvePublicSlug(slug: string): Promise<SlugStatus> {
  const row = await queryOne<{ live: boolean; moved_to: string | null }>(
    `SELECT
       EXISTS (SELECT 1 FROM news_articles n WHERE n.slug = $1 AND ${LIVE}) AS live,
       (SELECT n.slug FROM news_article_slugs s JOIN news_articles n ON n.id = s.article_id
         WHERE s.slug = $1 AND ${LIVE}) AS moved_to`,
    [slug],
  );
  if (row?.live) return { kind: 'live' };
  if (row?.moved_to) return { kind: 'moved', slug: row.moved_to };
  return { kind: 'missing' };
}

/** The newest live articles, whole, for the feed, the sitemap and llms.txt. */
export async function listPublic(limit = 20): Promise<EditorPost[]> {
  const { rows } = await query<PostRow>(
    `SELECT ${COLUMNS} ${FROM} WHERE ${LIVE} ORDER BY n.published_at DESC, n.created_at DESC LIMIT $1`,
    [limit],
  );
  return rows.map(recordOf);
}

export interface RelatedPost {
  slug: string;
  title: string;
  category: string;
  words: number;
}

/** Up to three live articles: most shared tags, then the same category, then newest. */
export async function relatedPublic(post: Pick<EditorPost, 'id' | 'tags' | 'category'>, limit = 3): Promise<RelatedPost[]> {
  const { rows } = await query<{ slug: string; title: string; category: string | null; words: number }>(
    `SELECT n.slug, n.title, n.category,
            coalesce(array_length(regexp_split_to_array(btrim(n.content), '\\s+'), 1), 0) AS words,
            cardinality(ARRAY(SELECT unnest(n.tags) INTERSECT SELECT unnest($2::text[]))) AS shared
       FROM news_articles n
      WHERE ${LIVE} AND n.id <> $1
        AND (n.tags && $2::text[] OR n.category = $3)
      ORDER BY shared DESC, (n.category = $3) DESC, n.published_at DESC
      LIMIT $4`,
    [post.id, post.tags, post.category || null, limit],
  );
  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    category: normalizeNewsCategory(row.category) ?? '',
    words: Number(row.words),
  }));
}

/** Every article not deleted, for the console's list, newest first. */
export async function listForAdmin(): Promise<EditorPost[]> {
  const { rows } = await query<PostRow>(
    `SELECT ${COLUMNS} ${FROM} WHERE n.deleted_at IS NULL
      ORDER BY coalesce(n.published_at, n.held_published_at, n.updated_at) DESC, n.created_at DESC`,
  );
  return rows.map(recordOf);
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

export class PostConflict extends Error {
  constructor(
    message: string,
    readonly field: keyof PostFields = 'slug',
  ) {
    super(message);
  }
}

const blank = (value: string) => (value.trim() === '' ? null : value);

/** The columns a save writes, in a fixed order. */
function columnValues(fields: PostFields): [string, unknown][] {
  return [
    ['slug', fields.slug],
    ['title', fields.title],
    ['excerpt', blank(fields.excerpt)],
    ['content', fields.bodyMd],
    ['meta_title', blank(fields.seoTitle)],
    ['meta_description', blank(fields.metaDescription)],
    ['focus_keyword', blank(fields.focusKeyword)],
    ['keywords', fields.keywords],
    ['canonical_url', blank(fields.canonicalUrl)],
    ['noindex', fields.noindex],
    ['og_title', blank(fields.ogTitle)],
    ['og_description', blank(fields.ogDescription)],
    ['og_image_url', blank(fields.ogImageUrl)],
    ['featured_image_url', blank(fields.coverUrl)],
    ['cover_alt', blank(fields.coverAlt)],
    ['answer', blank(fields.answer)],
    ['takeaways', fields.takeaways],
    ['faq', JSON.stringify(fields.faq)],
    ['steps', JSON.stringify(fields.steps)],
    ['sources', JSON.stringify(fields.sources)],
    ['about', fields.about],
    ['author_name', blank(fields.authorName)],
    ['author_role', blank(fields.authorRole)],
    ['author_url', blank(fields.authorUrl)],
    ['category', normalizeNewsCategory(fields.category)],
    ['tags', fields.tags],
  ];
}

async function slugTakenMessage(client: PoolClient, slug: string, ownId: string | null): Promise<string | null> {
  const former = await client.query<{ title: string }>(
    `SELECT n.title FROM news_article_slugs s JOIN news_articles n ON n.id = s.article_id
      WHERE s.slug = $1 AND ($2::uuid IS NULL OR s.article_id <> $2::uuid)`,
    [slug, ownId],
  );
  if (former.rows[0]) {
    return `${articlePath(slug)} redirects to “${former.rows[0].title}”. Choose another address.`;
  }
  return null;
}

function clashMessage(slug: string): string {
  return `Another article already lives at ${articlePath(slug)}. Choose another address.`;
}

export interface SaveOptions {
  intent: PostIntent;
  /** ISO, or null: "now", or the date the article already has. */
  publishAt: string | null;
  markUpdated: boolean;
  actorId: string;
}

export interface SaveResult {
  post: EditorPost;
  before: EditorPost | null;
  /** The address the article had before this save, when it changed. */
  previousSlug: string | null;
}

/**
 * Creates an article. The slug clash is settled by the unique index, with no
 * check first, because checking first races.
 */
export async function createPost(fields: PostFields, options: SaveOptions): Promise<SaveResult> {
  return transaction(async (client) => {
    const taken = await slugTakenMessage(client, fields.slug, null);
    if (taken) throw new PostConflict(taken);

    const values = columnValues(fields);
    const publish = options.intent === 'publish';
    const params = [...values.map(([, value]) => value), options.actorId, options.publishAt];
    const n = values.length;
    const placeholders = values.map(([column], i) => (['faq', 'steps', 'sources'].includes(column) ? `$${i + 1}::jsonb` : `$${i + 1}`));

    let id: string;
    try {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO news_articles (${values.map(([column]) => column).join(', ')}, author_id, updated_by, published_at, held_published_at)
         VALUES (${placeholders.join(', ')}, $${n + 1}, $${n + 1},
                 ${publish ? `coalesce($${n + 2}::timestamptz, NOW())` : 'NULL'},
                 ${publish ? 'NULL' : `$${n + 2}::timestamptz`})
         RETURNING id`,
        params,
      );
      id = rows[0]!.id;
    } catch (error) {
      if (isPgError(error, PG_ERROR.UNIQUE_VIOLATION)) throw new PostConflict(clashMessage(fields.slug));
      throw error;
    }

    const row = await client.query<PostRow>(`SELECT ${COLUMNS} ${FROM} WHERE n.id = $1`, [id]);
    return { post: recordOf(row.rows[0]!), before: null, previousSlug: null };
  });
}

/**
 * Saves an existing article, and publishes, schedules or unpublishes it as
 * asked, in one transaction. A rename of an article that was ever published
 * keeps its old address as a redirect; renaming back removes it.
 */
export async function savePost(id: string, fields: PostFields, options: SaveOptions): Promise<SaveResult | null> {
  return transaction(async (client) => {
    const current = await client.query<PostRow>(
      `SELECT ${COLUMNS} ${FROM} WHERE n.id = $1 AND n.deleted_at IS NULL FOR UPDATE OF n`,
      [id],
    );
    const row = current.rows[0];
    if (!row) return null;
    const before = recordOf(row);

    const renamed = row.slug !== fields.slug;
    if (renamed) {
      const taken = await slugTakenMessage(client, fields.slug, id);
      if (taken) throw new PostConflict(taken);
      await client.query(`DELETE FROM news_article_slugs WHERE slug = $1 AND article_id = $2`, [fields.slug, id]);
      if (row.ever_published) {
        await client.query(
          `INSERT INTO news_article_slugs (slug, article_id) VALUES ($1, $2)
           ON CONFLICT (slug) DO UPDATE SET article_id = EXCLUDED.article_id, created_at = NOW()`,
          [row.slug, id],
        );
      }
    }

    const values = columnValues(fields);
    const params: unknown[] = values.map(([, value]) => value);
    const sets = values.map(([column], i) =>
      ['faq', 'steps', 'sources'].includes(column) ? `${column} = $${i + 1}::jsonb` : `${column} = $${i + 1}`,
    );
    params.push(options.actorId);
    sets.push(`updated_by = $${params.length}`);

    const wasPublished = row.published_at !== null;
    const live = row.published_at !== null && new Date(row.published_at).getTime() <= Date.now();

    if (options.intent === 'publish') {
      params.push(options.publishAt);
      // Re-publishing an old article never makes it look new.
      sets.push(`published_at = coalesce($${params.length}::timestamptz, published_at, held_published_at, NOW())`);
      sets.push('held_published_at = NULL');
    } else if (options.intent === 'unpublish') {
      sets.push('held_published_at = coalesce(published_at, held_published_at)', 'published_at = NULL');
    } else if (options.publishAt) {
      params.push(options.publishAt);
      // A changed date on a save: a new schedule for a published article, the
      // date it will publish with for a draft.
      sets.push(
        wasPublished
          ? `published_at = $${params.length}::timestamptz`
          : `held_published_at = $${params.length}::timestamptz`,
      );
    }

    if (options.markUpdated && options.intent !== 'unpublish' && (live || options.intent === 'publish')) {
      sets.push('content_updated_at = NOW()');
    }

    params.push(id);
    try {
      await client.query(`UPDATE news_articles SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
    } catch (error) {
      if (isPgError(error, PG_ERROR.UNIQUE_VIOLATION)) throw new PostConflict(clashMessage(fields.slug));
      throw error;
    }

    const saved = await client.query<PostRow>(`SELECT ${COLUMNS} ${FROM} WHERE n.id = $1`, [id]);
    return { post: recordOf(saved.rows[0]!), before, previousSlug: renamed ? row.slug : null };
  });
}

/** Only drafts can be deleted: a live article is unpublished first. */
export async function deleteDraft(id: string): Promise<'deleted' | 'not-draft' | 'missing'> {
  const row = await queryOne<{ id: string }>(
    `UPDATE news_articles SET deleted_at = NOW()
      WHERE id = $1 AND deleted_at IS NULL AND published_at IS NULL
      RETURNING id`,
    [id],
  );
  if (row) return 'deleted';
  const exists = await queryOne<{ id: string }>(`SELECT id FROM news_articles WHERE id = $1 AND deleted_at IS NULL`, [id]);
  return exists ? 'not-draft' : 'missing';
}

/** Every address in use or redirecting, for picking a free one on import. */
export async function slugIsFree(slug: string): Promise<boolean> {
  const row = await queryOne<{ taken: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM news_articles WHERE slug = $1)
         OR EXISTS (SELECT 1 FROM news_article_slugs WHERE slug = $1) AS taken`,
    [slug],
  );
  return !row?.taken;
}

export async function recordImage(input: {
  fileKey: string;
  url: string;
  name: string;
  sizeBytes: number;
  uploadedBy: string;
}): Promise<{ id: string; url: string }> {
  const row = await queryOne<{ id: string; url: string }>(
    `INSERT INTO news_images (file_key, url, name, size_bytes, uploaded_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (file_key) DO UPDATE SET url = EXCLUDED.url
     RETURNING id, url`,
    [input.fileKey, input.url, input.name, input.sizeBytes, input.uploadedBy],
  );
  return row!;
}

/** How many live articles each stored category holds, for the index's filters. */
export async function categoryCounts(): Promise<{ category: string; count: number }[]> {
  const { rows } = await query<{ category: string | null; count: string }>(
    `SELECT n.category, count(*)::text AS count FROM news_articles n WHERE ${LIVE} GROUP BY n.category`,
  );
  const counts = new Map<string, number>();
  for (const row of rows) {
    const category = normalizeNewsCategory(row.category);
    if (category) counts.set(category, (counts.get(category) ?? 0) + Number(row.count));
  }
  return [...counts].map(([category, count]) => ({ category, count }));
}
