import { YAMLParseError, parse, stringify } from 'yaml';
import { EDITOR_ORDER, FIELD_LABELS, slugify } from './post';
import type { FaqItem, PostFields, SourceItem, StepItem } from './post';

/**
 * Markdown files in and out of the article editor: a YAML frontmatter block,
 * then the body (docs/news-publishing.md).
 *
 * Parsed with `yaml`, never gray-matter: gray-matter runs `---js` blocks as
 * code. Only a plain `---` opens frontmatter, and the alias cap stops a
 * "billion laughs" file. Pure, so the browser runs it too.
 */

export const MAX_FILE_BYTES = 200 * 1024;
export const MAX_BULK_FILES = 10;
export const MAX_BULK_BYTES = 900 * 1024;

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

export class FrontmatterError extends Error {}

export interface ImportedPost {
  /** Only what the file names. What it leaves out is not here. */
  fields: Partial<PostFields>;
  /** ISO, or null when the file gives none (or none that could be read). */
  publishedAt: string | null;
  contentUpdatedAt: string | null;
  /** The editor labels of every field filled, in the editor's order. */
  filled: string[];
  warnings: string[];
}

type Target =
  | keyof PostFields
  | 'date'
  | 'updated'
  | 'author'
  | 'cover'
  | 'categories'
  | 'ignore';

/** Every name the importer accepts, compared lower-cased with spaces and "-" as "_". */
const KEYS: Record<string, Target> = {
  title: 'title',
  slug: 'slug',
  permalink: 'slug',
  excerpt: 'excerpt',
  summary: 'excerpt',
  dek: 'excerpt',
  subtitle: 'excerpt',
  lede: 'excerpt',
  standfirst: 'excerpt',
  seo_title: 'seoTitle',
  meta_title: 'seoTitle',
  metatitle: 'seoTitle',
  description: 'metaDescription',
  meta_description: 'metaDescription',
  metadescription: 'metaDescription',
  seo_description: 'metaDescription',
  focus_keyword: 'focusKeyword',
  focus_keyphrase: 'focusKeyword',
  keyphrase: 'focusKeyword',
  keyword: 'focusKeyword',
  keywords: 'keywords',
  canonical: 'canonicalUrl',
  canonical_url: 'canonicalUrl',
  canonicalurl: 'canonicalUrl',
  noindex: 'noindex',
  og_title: 'ogTitle',
  social_title: 'ogTitle',
  og_description: 'ogDescription',
  social_description: 'ogDescription',
  og_image: 'ogImageUrl',
  social_image: 'ogImageUrl',
  cover: 'cover',
  cover_image: 'cover',
  image: 'cover',
  featured_image: 'cover',
  hero: 'cover',
  hero_image: 'cover',
  cover_alt: 'coverAlt',
  image_alt: 'coverAlt',
  alt: 'coverAlt',
  answer: 'answer',
  short_answer: 'answer',
  tldr: 'answer',
  tl_dr: 'answer',
  takeaways: 'takeaways',
  key_takeaways: 'takeaways',
  highlights: 'takeaways',
  faq: 'faq',
  faqs: 'faq',
  questions: 'faq',
  steps: 'steps',
  howto: 'steps',
  how_to: 'steps',
  sources: 'sources',
  references: 'sources',
  citations: 'sources',
  about: 'about',
  entities: 'about',
  topics: 'about',
  author: 'author',
  author_name: 'authorName',
  author_role: 'authorRole',
  author_title: 'authorRole',
  author_url: 'authorUrl',
  category: 'category',
  section: 'category',
  categories: 'categories',
  tags: 'tags',
  date: 'date',
  published: 'date',
  published_at: 'date',
  publishdate: 'date',
  publish_date: 'date',
  pubdate: 'date',
  updated: 'updated',
  updated_at: 'updated',
  lastmod: 'updated',
  last_modified: 'updated',
  modified: 'updated',
  // Recognised, then ignored on purpose: an import is always a draft.
  draft: 'ignore',
  status: 'ignore',
  layout: 'ignore',
  type: 'ignore',
};

function normaliseKey(key: string): string {
  return key.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(asText).filter(Boolean);
  const text = asText(value);
  return text ? text.split(',').map((item) => item.trim()).filter(Boolean) : [];
}

function pick(row: Record<string, unknown>, names: string[]): string {
  for (const name of names) {
    for (const [key, value] of Object.entries(row)) {
      if (normaliseKey(key) === name) return asText(value);
    }
  }
  return '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asFaq(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((row) => ({
    q: pick(row, ['q', 'question', 'name']),
    a: pick(row, ['a', 'answer', 'text']),
  }));
}

function asSteps(value: unknown): StepItem[] {
  if (!Array.isArray(value)) return [];
  return value.map((row, index) =>
    isRecord(row)
      ? { name: pick(row, ['name', 'title', 'step']), text: pick(row, ['text', 'description', 'body']) }
      : { name: `Step ${index + 1}`, text: asText(row) },
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function asSources(value: unknown): SourceItem[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    if (!isRecord(row)) {
      const url = asText(row);
      return { title: hostOf(url), url, publisher: '' };
    }
    return {
      title: pick(row, ['title', 'name']),
      url: pick(row, ['url', 'link', 'href']),
      publisher: pick(row, ['publisher', 'site', 'source']),
    };
  });
}

function asDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const text = asText(value);
  if (!text) return null;
  const time = Date.parse(text);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function asBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  return ['true', 'yes', '1', 'on'].includes(asText(value).toLowerCase());
}

/** The last segment of a permalink such as /news/x/ or a full URL. */
function asSlug(value: unknown): string {
  const text = asText(value);
  const segment = text.split(/[?#]/)[0]!.split('/').filter(Boolean).pop() ?? '';
  return segment.replace(/\.(md|html?)$/i, '');
}

/** Reads one file. Throws FrontmatterError with a reason a person can act on. */
export function readMarkdownFile(source: string): ImportedPost {
  if (new TextEncoder().encode(source).length > MAX_FILE_BYTES) {
    throw new FrontmatterError(`The file is over ${MAX_FILE_BYTES / 1024} KB. Split it, or trim it first.`);
  }

  const match = FRONTMATTER.exec(source);
  let body = (match ? source.slice(match[0].length) : source.replace(/^\uFEFF/, '')).replace(/\r\n?/g, '\n');
  let front: unknown = {};

  if (match && match[1] !== undefined) {
    try {
      front = parse(match[1], { maxAliasCount: 50 }) ?? {};
    } catch (error) {
      if (error instanceof YAMLParseError) {
        const line = (error.linePos?.[0]?.line ?? 1) + 1;
        const reason = error.message.split('\n')[0]!.replace(/ at line \d+, column \d+:?$/, '');
        throw new FrontmatterError(`The frontmatter on line ${line} is not valid YAML: ${reason}`);
      }
      throw new FrontmatterError('The frontmatter could not be read.');
    }
  }
  if (!isRecord(front)) {
    throw new FrontmatterError('The frontmatter must be a list of `key: value` lines.');
  }

  const fields: Partial<PostFields> = {};
  const warnings: string[] = [];
  let publishedAt: string | null = null;
  let contentUpdatedAt: string | null = null;

  for (const [rawKey, value] of Object.entries(front)) {
    const target = KEYS[normaliseKey(rawKey)];
    if (!target) {
      warnings.push(`Not used: ${rawKey}`);
      continue;
    }
    switch (target) {
      case 'ignore':
        break;
      case 'date':
      case 'updated': {
        const date = asDate(value);
        if (!date) warnings.push(`The ${rawKey} “${asText(value)}” is not a date this can read, so it was left out.`);
        else if (target === 'date') publishedAt = date;
        else contentUpdatedAt = date;
        break;
      }
      case 'author':
        if (isRecord(value)) {
          const name = pick(value, ['name']);
          const role = pick(value, ['role', 'title', 'job_title']);
          const url = pick(value, ['url', 'link', 'website']);
          if (name) fields.authorName = name;
          if (role) fields.authorRole = role;
          if (url) fields.authorUrl = url;
        } else if (asText(value)) {
          fields.authorName = asText(value);
        }
        break;
      case 'cover':
        if (isRecord(value)) {
          const src = pick(value, ['src', 'url']);
          const alt = pick(value, ['alt']);
          if (src) fields.coverUrl = src;
          if (alt) fields.coverAlt = alt;
        } else if (asText(value)) {
          fields.coverUrl = asText(value);
        }
        break;
      case 'categories': {
        const first = asList(value)[0];
        if (first) fields.category = first;
        break;
      }
      case 'slug':
        fields.slug = asSlug(value);
        break;
      case 'noindex':
        fields.noindex = asBoolean(value);
        break;
      case 'keywords':
      case 'takeaways':
      case 'about':
      case 'tags':
        fields[target] = asList(value);
        break;
      case 'faq':
        fields.faq = asFaq(value);
        break;
      case 'steps':
        fields.steps = asSteps(value);
        break;
      case 'sources':
        fields.sources = asSources(value);
        break;
      default:
        (fields as Record<string, unknown>)[target] = asText(value);
    }
  }

  // A description with no summary fills both.
  if (fields.metaDescription && !fields.excerpt) fields.excerpt = fields.metaDescription;

  // A leading "# Title": the title when the frontmatter has none; removed when
  // it matches, because the page already has its one H1.
  const heading = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\n|$)/.exec(body);
  if (heading) {
    const text = heading[1]!.trim();
    if (!fields.title) fields.title = text;
    if (fields.title === text) body = body.slice(heading[0].length);
  }
  body = body.replace(/^\s*\n/, '').trimEnd();
  if (body) fields.bodyMd = body;

  // Drop fields the file left empty, so they do not overwrite the editor's.
  for (const key of Object.keys(fields) as (keyof PostFields)[]) {
    const value = fields[key];
    if (value === '' || (Array.isArray(value) && value.length === 0)) delete fields[key];
  }

  const filled = EDITOR_ORDER.filter((key) => key in fields).map((key) => FIELD_LABELS[key]);
  return { fields, publishedAt, contentUpdatedAt, filled, warnings };
}

/** A title for a file that names none: "lekki-update_2.md" reads "lekki update 2". */
export function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

/** The slug an import uses: the file's, else the title's, else the file name's, else "article". */
export function importSlug(fields: Partial<PostFields>, fileName: string): string {
  return (
    slugify(fields.slug ?? '') ||
    slugify(fields.title ?? '') ||
    slugify(titleFromFileName(fileName)) ||
    'article'
  );
}

/**
 * The article as a file: frontmatter, a blank line, the body. Empty fields are
 * left out, so it reads like one a person wrote; reading it back gives the
 * same article.
 */
export function writeMarkdownFile(
  post: PostFields,
  dates: { publishedAt?: string | null; contentUpdatedAt?: string | null } = {},
): string {
  const front: Record<string, unknown> = {};
  const put = (key: string, value: unknown) => {
    if (value === '' || value === null || value === undefined || value === false) return;
    if (Array.isArray(value) && value.length === 0) return;
    front[key] = value;
  };

  put('title', post.title);
  put('slug', post.slug);
  put('summary', post.excerpt);
  put('seo_title', post.seoTitle);
  put('description', post.metaDescription);
  put('focus_keyword', post.focusKeyword);
  put('keywords', post.keywords);
  put('category', post.category);
  put('tags', post.tags);
  if (post.authorName || post.authorRole || post.authorUrl) {
    const author: Record<string, string> = {};
    if (post.authorName) author.name = post.authorName;
    if (post.authorRole) author.role = post.authorRole;
    if (post.authorUrl) author.url = post.authorUrl;
    front.author = author;
  }
  put('date', dates.publishedAt ?? '');
  put('updated', dates.contentUpdatedAt ?? '');
  put('cover', post.coverUrl);
  put('cover_alt', post.coverAlt);
  put('og_title', post.ogTitle);
  put('og_description', post.ogDescription);
  put('og_image', post.ogImageUrl);
  put('canonical', post.canonicalUrl);
  put('noindex', post.noindex);
  put('answer', post.answer);
  put('takeaways', post.takeaways);
  put('faq', post.faq.map((row) => ({ q: row.q, a: row.a })));
  put('steps', post.steps.map((row) => ({ name: row.name, text: row.text })));
  put(
    'sources',
    post.sources.map((row) =>
      row.publisher ? { title: row.title, url: row.url, publisher: row.publisher } : { title: row.title, url: row.url },
    ),
  );
  put('about', post.about);

  const yaml = stringify(front, { lineWidth: 0 });
  return `---\n${yaml}---\n\n${post.bodyMd.trim()}\n`;
}

/** The file editors download to start an article outside the console. */
export const MARKDOWN_TEMPLATE = `---
# Only the headline is required. Everything else can be filled in later in the editor.
title: How do you check a developer's track record before you buy off-plan?
# The address: /news/<slug>. Left out, it is made from the headline.
slug: check-a-developers-track-record
# One or two sentences under the headline, and on the news index.
summary: Five checks that show whether a developer finishes what it starts, and the documents to ask for at each step.
category: industry_insight
tags: [buying off-plan, due diligence]

# --- Search ---
# The title in search results, if it should differ from the headline. Aim for 30 to 60 characters.
seo_title: How to check a property developer's track record
# The description in search results. Aim for 70 to 160 characters.
description: Five checks that show whether a Nigerian property developer finishes what it starts, and the documents to ask for before you buy off-plan.
# The phrase you most want this article found for. The checklist looks for it in the title, description, address, first paragraph and a heading.
focus_keyword: developer track record
keywords: [off-plan property, property due diligence, lagos real estate]

# --- Who wrote it ---
author:
  name: Your name
  role: Your role

# --- Answer engines (Google, ChatGPT, Perplexity, voice assistants) ---
# A direct answer to the question in the headline, 40 to 60 words. Shown at the top of the article.
answer: Visit two or three projects the developer has finished, ask for the title documents and building approvals of the one you are buying into, and read the payment schedule against the construction milestones. A developer with a clear record will show you all of it without being chased.
# Three to five points a reader, or a machine, can quote on their own.
takeaways:
  - Visit finished projects, not just show flats.
  - Ask for title documents and building approvals in writing.
  - Tie payments to construction milestones you can verify.
faq:
  - q: What documents should a developer show me?
    a: The title to the land, the building plan approval, and a contract that names the delivery date and what happens if it slips.
  - q: Can I see progress without visiting the site?
    a: Ask for dated site photographs and milestone records. CoBuilt publishes these for each development in its Project Passport.
steps:
  - name: Visit finished work
    text: Ask for the addresses of two or three completed projects and go and see them.
  - name: Check the paperwork
    text: Request the title and approvals for the project you are buying into, and have a lawyer read them.
# Where the facts in the article come from.
sources:
  - title: The source's title
    url: https://example.com/source
    publisher: Who published it
# What the article is about, as things a search engine knows: places, organisations, standards.
about: [Lagos, Real estate development]

# --- Sharing and advanced (usually left out) ---
# cover: https://...           # an https image address, or upload one in the editor
# cover_alt: What the image shows
# og_title: A different title for social shares
# og_description: A different description for social shares
# canonical: https://...       # only if this article first appeared on another site
# noindex: true                # keep this article out of search results
# date: 2026-11-10             # the publish date, used when you publish
---

Start with the paragraph that answers the question. Search engines and answer
engines read the first paragraph first.

## A heading for each part

Write in plain Markdown. **Bold**, *italic*, [links](https://example.com),
lists, > quotes and tables all work. HTML does not: it shows as text.

![Describe the image for people who cannot see it](https://example.com/image.jpg "An optional caption")
`;
