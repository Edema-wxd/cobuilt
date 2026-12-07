import { z } from 'zod';

/**
 * An article as the editor, the importer and the save endpoint see it, and
 * the one schema that validates it in all three places
 * (docs/news-publishing.md).
 *
 * Optional text is "" here and null in the database: the repository maps it
 * once, so no form ever handles a null. Pure: no database, no React, safe in
 * the browser bundle.
 */

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SLUG_MAX = 80;

/** A URL-safe slug: lower case, accents folded, "&" as "and", trimmed at a word boundary. */
export function slugify(text: string, max = SLUG_MAX): string {
  const base = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (base.length <= max) return base;
  const cut = base.slice(0, max + 1);
  const lastHyphen = cut.lastIndexOf('-');
  return (lastHyphen > 0 ? cut.slice(0, lastHyphen) : base.slice(0, max)).replace(/-+$/g, '');
}

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/** A path on this site, such as /images/lekki.webp. Never protocol-relative. */
export function isSitePath(value: string): boolean {
  return /^\/(?!\/)[^\s]*$/.test(value);
}

/** An image the site will show: https, or a file on this site. */
export function isImageUrl(value: string): boolean {
  return isHttpsUrl(value) || isSitePath(value);
}

/** Words the way a reader counts them: tokens containing a letter or digit. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

export interface FaqItem {
  q: string;
  a: string;
}
export interface StepItem {
  name: string;
  text: string;
}
export interface SourceItem {
  title: string;
  url: string;
  publisher: string;
}

export interface PostFields {
  slug: string;
  title: string;
  excerpt: string;
  bodyMd: string;
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  keywords: string[];
  canonicalUrl: string;
  noindex: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  coverUrl: string;
  coverAlt: string;
  answer: string;
  takeaways: string[];
  faq: FaqItem[];
  steps: StepItem[];
  sources: SourceItem[];
  about: string[];
  authorName: string;
  authorRole: string;
  authorUrl: string;
  category: string;
  tags: string[];
}

export const EMPTY_POST: PostFields = {
  slug: '',
  title: '',
  excerpt: '',
  bodyMd: '',
  seoTitle: '',
  metaDescription: '',
  focusKeyword: '',
  keywords: [],
  canonicalUrl: '',
  noindex: false,
  ogTitle: '',
  ogDescription: '',
  ogImageUrl: '',
  coverUrl: '',
  coverAlt: '',
  answer: '',
  takeaways: [],
  faq: [],
  steps: [],
  sources: [],
  about: [],
  authorName: '',
  authorRole: '',
  authorUrl: '',
  category: '',
  tags: [],
};

/** Every field's label in the editor, in the editor's order. Errors and import notes use these. */
export const FIELD_LABELS: Record<keyof PostFields, string> = {
  title: 'Headline',
  slug: 'Address',
  excerpt: 'Summary',
  bodyMd: 'Body',
  seoTitle: 'Search title',
  metaDescription: 'Search description',
  focusKeyword: 'Focus keyword',
  keywords: 'Keywords',
  answer: 'Short answer',
  takeaways: 'Key takeaways',
  faq: 'Questions',
  steps: 'Steps',
  sources: 'Sources',
  coverUrl: 'Cover image',
  coverAlt: 'Cover description',
  ogTitle: 'Social title',
  ogDescription: 'Social description',
  ogImageUrl: 'Social image',
  authorName: 'Author',
  authorRole: "Author's role",
  authorUrl: 'Author page',
  category: 'Category',
  tags: 'Tags',
  about: 'Topics',
  canonicalUrl: 'Canonical address',
  noindex: 'Hide from search',
};

export const EDITOR_ORDER = Object.keys(FIELD_LABELS) as (keyof PostFields)[];

/** The hard limits a save refuses past, and the targets the counters aim for. */
export const LIMITS = {
  title: 120,
  slug: SLUG_MAX,
  excerpt: 300,
  bodyMd: 200_000,
  seoTitle: 70,
  metaDescription: 200,
  focusKeyword: 80,
  answer: 800,
  takeaways: 7,
  faq: 12,
  steps: 15,
  sources: 20,
  keywords: 12,
  about: 10,
  tags: 12,
} as const;

export const TARGETS = {
  excerpt: [80, 220],
  seoTitle: [30, 60],
  metaDescription: [70, 160],
  answerWords: [40, 60],
  takeaways: [3, 5],
  words: 600,
} as const;

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);

const httpsUrl = text(500).refine((v) => v === '' || isHttpsUrl(v), {
  message: 'Use a full address starting with https://',
});

const imageUrl = text(500).refine((v) => v === '' || isImageUrl(v), {
  message: 'Use a full address starting with https://, or upload an image.',
});

/** Blanks dropped, repeats removed ignoring case, then capped. */
const stringList = (itemMax: number, count: number, lowerCase = false) =>
  z
    .array(z.string())
    .transform((items) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of items) {
        const item = lowerCase ? raw.trim().toLowerCase() : raw.trim();
        const key = item.toLowerCase();
        if (!item || seen.has(key)) continue;
        seen.add(key);
        out.push(item);
      }
      return out;
    })
    .pipe(
      z
        .array(z.string().max(itemMax, `Keep each one under ${itemMax} characters.`))
        .max(count, `Up to ${count}.`),
    );

function withoutBlankRows(rows: unknown): unknown {
  if (!Array.isArray(rows)) return rows;
  return rows.filter(
    (row) =>
      row &&
      typeof row === 'object' &&
      Object.values(row as Record<string, unknown>).some((v) => typeof v === 'string' && v.trim() !== ''),
  );
}

export const postFieldsSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Give the article an address.')
    .max(SLUG_MAX, `Keep it under ${SLUG_MAX} characters.`)
    .regex(SLUG_PATTERN, 'Use lower-case letters, numbers and single hyphens only.'),
  title: text(LIMITS.title).min(1, 'Give the article a headline.'),
  excerpt: text(LIMITS.excerpt),
  bodyMd: z.string().max(LIMITS.bodyMd, 'The article is too long to save in one piece.'),
  seoTitle: text(LIMITS.seoTitle),
  metaDescription: text(LIMITS.metaDescription),
  focusKeyword: text(LIMITS.focusKeyword),
  keywords: stringList(60, LIMITS.keywords),
  canonicalUrl: httpsUrl,
  noindex: z.boolean(),
  ogTitle: text(120),
  ogDescription: text(300),
  ogImageUrl: imageUrl,
  coverUrl: imageUrl,
  coverAlt: text(200),
  answer: text(LIMITS.answer),
  takeaways: stringList(240, LIMITS.takeaways),
  faq: z.preprocess(
    withoutBlankRows,
    z
      .array(
        z.object({
          q: text(200).min(1, 'Each question needs its question.'),
          a: text(1500).min(1, 'Each question needs an answer.'),
        }),
      )
      .max(LIMITS.faq, `Up to ${LIMITS.faq}.`),
  ),
  steps: z.preprocess(
    withoutBlankRows,
    z
      .array(
        z.object({
          name: text(120).min(1, 'Each step needs a name.'),
          text: text(1000).min(1, 'Each step needs its instructions.'),
        }),
      )
      .max(LIMITS.steps, `Up to ${LIMITS.steps}.`),
  ),
  sources: z.preprocess(
    withoutBlankRows,
    z
      .array(
        z.object({
          title: text(200).min(1, 'Each source needs a title.'),
          url: httpsUrl.refine((v) => v !== '', { message: 'Each source needs its address.' }),
          publisher: text(120).default(''),
        }),
      )
      .max(LIMITS.sources, `Up to ${LIMITS.sources}.`),
  ),
  about: stringList(80, LIMITS.about),
  authorName: text(80),
  authorRole: text(120),
  authorUrl: httpsUrl,
  category: text(100),
  tags: stringList(40, LIMITS.tags, true),
});

/** What publishing needs on top: a cover must be described. (The body check is the save's.) */
export const postSchema = postFieldsSchema.superRefine((post, ctx) => {
  if (post.coverUrl && !post.coverAlt) {
    ctx.addIssue({
      code: 'custom',
      path: ['coverAlt'],
      message: 'Describe the cover image for people who cannot see it.',
    });
  }
});

/** The first problem, in the editor's own words: "Search title: Keep it under 70 characters." */
export function firstPostIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'The article could not be saved.';
  const [field, row] = issue.path;
  const label = FIELD_LABELS[field as keyof PostFields] ?? String(field ?? 'Article');
  const where = typeof row === 'number' ? `${label} ${row + 1}` : label;
  return `${where}: ${issue.message}`;
}

/** What the save endpoint is asked to do, from the button pressed. */
export const POST_INTENTS = ['save', 'publish', 'unpublish'] as const;
export type PostIntent = (typeof POST_INTENTS)[number];

export const savePostBody = z.object({
  post: z.unknown(),
  intent: z.enum(POST_INTENTS).default('save'),
  /** ISO, or empty for "now" (or the date the article already has). */
  publishAt: z
    .string()
    .trim()
    .refine((v) => v === '' || !Number.isNaN(Date.parse(v)), 'Give the publish date as a date and time.')
    .default(''),
  markUpdated: z.boolean().default(false),
});
export type SavePostBody = z.infer<typeof savePostBody>;

/** Draft, Scheduled (a date to come) or Published. */
export type PostState = 'draft' | 'scheduled' | 'published';

export function postState(publishedAt: string | Date | null, now: Date = new Date()): PostState {
  if (!publishedAt) return 'draft';
  return new Date(publishedAt).getTime() > now.getTime() ? 'scheduled' : 'published';
}

export function isPublic(publishedAt: string | Date | null, now: Date = new Date()): boolean {
  return postState(publishedAt, now) === 'published';
}

export const STATE_LABELS: Record<PostState, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  published: 'Published',
};
