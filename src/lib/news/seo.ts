import type { Metadata } from 'next';
import { newsCategoryLabel } from '../news-categories';
import { plainText } from './markdown';
import type { RenderedPost } from './markdown';
import { TARGETS, countWords, slugify } from './post';
import type { PostFields } from './post';
import {
  LANGUAGE,
  LOGO_PATH,
  NEWS_DESCRIPTION,
  NEWS_NAME,
  NEWS_PATH,
  OG_LOCALE,
  SITE_NAME,
  SITE_ORIGIN,
  absoluteUrl,
  articlePath,
  articleUrl,
} from './site';

/**
 * Everything a machine reads about an article: head tags, JSON-LD, the
 * editor's checklist, the RSS feed and the Markdown copy
 * (docs/news-publishing.md). Pure, so the editor's previews use it too.
 */

/** An article as stored, with the dates the outputs need. */
export interface PostRecord extends PostFields {
  id: string;
  /** ISO. Null for a draft. */
  publishedAt: string | null;
  contentUpdatedAt: string | null;
  updatedAt: string;
  /** The name of the account that created it: the byline when no author is named. */
  accountName: string;
}

export const ORG_ID = `${SITE_ORIGIN}/#organization`;
export const WEBSITE_ID = `${SITE_ORIGIN}/#website`;
export const BLOG_ID = `${SITE_ORIGIN}${NEWS_PATH}#blog`;

export function bylineName(post: Pick<PostRecord, 'authorName' | 'accountName'>): string {
  return post.authorName || post.accountName;
}

export function sectionLabel(post: Pick<PostFields, 'category'>): string {
  return post.category ? newsCategoryLabel(post.category) : '';
}

export function searchTitle(post: Pick<PostFields, 'seoTitle' | 'title'>): string {
  return post.seoTitle || `${post.title} · ${SITE_NAME}`;
}

export function searchDescription(post: Pick<PostFields, 'metaDescription' | 'excerpt'>): string {
  return post.metaDescription || post.excerpt;
}

export function canonicalOf(post: Pick<PostFields, 'canonicalUrl' | 'slug'>): string {
  return post.canonicalUrl || articleUrl(post.slug);
}

/** Indexable and self-canonical: listed in the sitemap and llms.txt. */
export function isListed(post: Pick<PostFields, 'noindex' | 'canonicalUrl'>): boolean {
  return !post.noindex && !post.canonicalUrl;
}

/** The generated card, versioned by the last save so platforms fetch it again after an edit. */
export function cardUrl(post: { slug: string; updatedAt: string }): string {
  const version = Math.floor(new Date(post.updatedAt).getTime() / 1000).toString(36);
  return `${articleUrl(post.slug)}/card?v=${version}`;
}

export function socialImage(post: PostRecord): { url: string; alt: string; generated: boolean } {
  if (post.ogImageUrl) {
    return { url: absoluteUrl(post.ogImageUrl), alt: post.coverAlt || post.title, generated: false };
  }
  return { url: cardUrl(post), alt: post.title, generated: true };
}

export function postMetadata(post: PostRecord): Metadata {
  const canonical = canonicalOf(post);
  const description = searchDescription(post) || undefined;
  const title = post.ogTitle || post.seoTitle || post.title;
  const shareDescription = post.ogDescription || description;
  const image = socialImage(post);
  const author = bylineName(post);
  const keywords = [post.focusKeyword, ...post.keywords].filter(Boolean);

  return {
    title: { absolute: searchTitle(post) },
    description,
    ...(keywords.length ? { keywords } : {}),
    ...(author ? { authors: [{ name: author, ...(post.authorUrl ? { url: post.authorUrl } : {}) }] } : {}),
    ...(post.category ? { category: sectionLabel(post) } : {}),
    alternates: {
      canonical,
      types: {
        'application/rss+xml': `${SITE_ORIGIN}${NEWS_PATH}/rss.xml`,
        'text/markdown': `${articleUrl(post.slug)}.md`,
      },
    },
    robots: post.noindex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
        },
    // The whole object, never a patch: Next merges openGraph shallowly.
    openGraph: {
      type: 'article',
      url: canonical,
      siteName: SITE_NAME,
      locale: OG_LOCALE,
      title,
      ...(shareDescription ? { description: shareDescription } : {}),
      ...(post.publishedAt ? { publishedTime: post.publishedAt } : {}),
      ...(post.publishedAt ? { modifiedTime: post.contentUpdatedAt ?? post.publishedAt } : {}),
      ...(author ? { authors: [post.authorUrl || author] } : {}),
      ...(post.category ? { section: sectionLabel(post) } : {}),
      ...(post.tags.length ? { tags: post.tags } : {}),
      images: [{ url: image.url, width: 1200, height: 630, alt: image.alt }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      ...(shareDescription ? { description: shareDescription } : {}),
      images: [{ url: image.url, alt: image.alt }],
    },
  };
}

export function indexMetadata(): Metadata {
  const url = `${SITE_ORIGIN}${NEWS_PATH}`;
  return {
    title: { absolute: `${NEWS_NAME} · ${SITE_NAME}` },
    description: NEWS_DESCRIPTION,
    alternates: { canonical: url, types: { 'application/rss+xml': `${url}/rss.xml` } },
    robots: { index: true, follow: true },
    openGraph: {
      type: 'website',
      url,
      siteName: SITE_NAME,
      locale: OG_LOCALE,
      title: `${NEWS_NAME} · ${SITE_NAME}`,
      description: NEWS_DESCRIPTION,
    },
    twitter: { card: 'summary_large_image', title: `${NEWS_NAME} · ${SITE_NAME}`, description: NEWS_DESCRIPTION },
  };
}

/** Drops empty values, so a node states only what is known. */
export function compact<T extends Record<string, unknown>>(node: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out as T;
}

/** `<` escaped, so a title holding `</script>` cannot close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function organization() {
  return compact({
    '@type': 'Organization',
    '@id': ORG_ID,
    name: SITE_NAME,
    url: SITE_ORIGIN,
    logo: `${SITE_ORIGIN}${LOGO_PATH}`,
  });
}

function website() {
  return { '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE_NAME, url: SITE_ORIGIN, inLanguage: LANGUAGE, publisher: { '@id': ORG_ID } };
}

function blog(extra: Record<string, unknown> = {}) {
  return {
    '@type': 'Blog',
    '@id': BLOG_ID,
    name: `${NEWS_NAME} from ${SITE_NAME}`,
    url: `${SITE_ORIGIN}${NEWS_PATH}`,
    description: NEWS_DESCRIPTION,
    inLanguage: LANGUAGE,
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
    ...extra,
  };
}

export function postJsonLd(post: PostRecord, rendered: Pick<RenderedPost, 'words' | 'readingMinutes'>) {
  const url = articleUrl(post.slug);
  const speakable = [post.answer ? '#short-answer' : null, post.takeaways.length ? '#key-takeaways' : null].filter(
    (selector): selector is string => Boolean(selector),
  );
  const images = [post.coverUrl ? absoluteUrl(post.coverUrl) : '', socialImage(post).url]
    .filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index);

  const article = compact({
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: post.title.slice(0, 110),
    name: post.title,
    description: searchDescription(post) || undefined,
    abstract: post.answer || undefined,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    image: images,
    datePublished: post.publishedAt ?? undefined,
    dateModified: post.contentUpdatedAt ?? post.publishedAt ?? undefined,
    author: post.authorName
      ? compact({
          '@type': 'Person',
          name: post.authorName,
          jobTitle: post.authorRole || undefined,
          url: post.authorUrl || undefined,
          worksFor: { '@id': ORG_ID },
        })
      : { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': BLOG_ID },
    articleSection: sectionLabel(post) || undefined,
    keywords: [post.focusKeyword, ...post.keywords].filter(Boolean).join(', ') || undefined,
    about: post.about.map((name) => ({ '@type': 'Thing', name })),
    citation: post.sources.map((source) =>
      compact({
        '@type': 'CreativeWork',
        name: source.title,
        url: source.url,
        publisher: source.publisher ? { '@type': 'Organization', name: source.publisher } : undefined,
      }),
    ),
    wordCount: rendered.words,
    timeRequired: `PT${rendered.readingMinutes}M`,
    inLanguage: LANGUAGE,
    speakable: speakable.length ? { '@type': 'SpeakableSpecification', cssSelector: speakable } : undefined,
  });

  const graph: Record<string, unknown>[] = [
    organization(),
    website(),
    blog(),
    article,
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_ORIGIN },
        { '@type': 'ListItem', position: 2, name: NEWS_NAME, item: `${SITE_ORIGIN}${NEWS_PATH}` },
        { '@type': 'ListItem', position: 3, name: post.title, item: url },
      ],
    },
  ];

  if (post.faq.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: post.faq.map((row) => ({
        '@type': 'Question',
        name: row.q,
        acceptedAnswer: { '@type': 'Answer', text: row.a },
      })),
    });
  }

  if (post.steps.length) {
    graph.push({
      '@type': 'HowTo',
      '@id': `${url}#howto`,
      name: post.title,
      step: post.steps.map((step, index) => ({
        '@type': 'HowToStep',
        position: index + 1,
        name: step.name,
        text: step.text,
        url: `${url}#step-${index + 1}`,
      })),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export interface IndexEntry {
  slug: string;
  title: string;
  excerpt: string;
  metaDescription: string;
  publishedAt: string | null;
}

export function indexJsonLd(posts: IndexEntry[]) {
  const url = `${SITE_ORIGIN}${NEWS_PATH}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization(),
      website(),
      blog({
        blogPost: posts.map((post) =>
          compact({
            '@type': 'BlogPosting',
            '@id': `${articleUrl(post.slug)}#article`,
            headline: post.title.slice(0, 110),
            url: articleUrl(post.slug),
            datePublished: post.publishedAt ?? undefined,
            description: post.metaDescription || post.excerpt || undefined,
          }),
        ),
      }),
      {
        '@type': 'ItemList',
        itemListElement: posts.map((post, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: articleUrl(post.slug),
          name: post.title,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_ORIGIN },
          { '@type': 'ListItem', position: 2, name: NEWS_NAME, item: url },
        ],
      },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* The editor's checklist                                              */
/* ------------------------------------------------------------------ */

export type CheckGroup = 'Search' | 'Answer engines' | 'Readers';

export interface Check {
  group: CheckGroup;
  label: string;
  pass: boolean;
  detail: string;
}

export const CHECK_COUNT = 18;

/** Lower case, apostrophes gone, spaces collapsed. */
function matchable(text: string): string {
  return text.toLowerCase().replace(/['’]/g, '').replace(/\s+/g, ' ').trim();
}

function inRange(value: number, [low, high]: readonly [number, number]): boolean {
  return value >= low && value <= high;
}

/**
 * What helps an article be found, answered from and quoted. Guidance only: it
 * never blocks a save or a publish, because a short news item can rightly fail
 * the length check.
 */
export function auditPost(post: PostFields, rendered: RenderedPost): Check[] {
  const keyword = matchable(post.focusKeyword);
  const title = post.seoTitle || `${post.title} · ${SITE_NAME}`;
  const description = searchDescription(post);
  const subheadings = rendered.headings.filter((h) => h.level === 2 || h.level === 3);
  const internalLinks = rendered.links.filter((link) => link.internal).length;
  const undescribed =
    rendered.images.filter((image) => !image.alt.trim()).length + (post.coverUrl && !post.coverAlt.trim() ? 1 : 0);
  const answerWords = countWords(post.answer);
  const takeaways = post.takeaways.filter((item) => item.trim()).length;
  const questions = post.faq.filter((row) => row.q.trim() && row.a.trim()).length;
  const sources = post.sources.filter((row) => row.title.trim() && row.url.trim()).length;
  const bodyHasH1 = rendered.headings.some((h) => h.level === 1);
  let skips = false;
  let previous = 1;
  for (const heading of rendered.headings) {
    if (heading.level > previous + 1) skips = true;
    previous = heading.level;
  }

  const needKeyword = 'Set a focus keyword first.';
  const keywordCheck = (where: string, haystack: string, detail: string): Check => ({
    group: 'Search',
    label: `Focus keyword is in the ${where}`,
    pass: Boolean(keyword) && matchable(haystack).includes(keyword),
    detail: keyword ? (matchable(haystack).includes(keyword) ? 'Found' : detail) : needKeyword,
  });

  return [
    {
      group: 'Search',
      label: 'Search title is 30–60 characters',
      pass: inRange(title.length, TARGETS.seoTitle),
      detail: `${title.length} characters`,
    },
    {
      group: 'Search',
      label: 'Search description is 70–160 characters',
      pass: inRange(description.length, TARGETS.metaDescription),
      detail: description
        ? `${description.length} characters${post.metaDescription ? '' : ', from the summary'}`
        : 'None yet. The summary is used when this is empty.',
    },
    {
      group: 'Search',
      label: 'A focus keyword is set',
      pass: Boolean(keyword),
      detail: keyword ? post.focusKeyword : 'The phrase you most want this article found for.',
    },
    keywordCheck('search title', title, 'Not found'),
    keywordCheck('search description', description, 'Not found'),
    {
      group: 'Search',
      label: 'Focus keyword is in the address',
      pass: Boolean(keyword) && post.slug.includes(slugify(keyword)),
      detail: keyword ? articlePath(post.slug || '…') : needKeyword,
    },
    keyword
      ? keywordCheck(
          'first paragraph',
          rendered.firstParagraph,
          rendered.firstParagraph ? 'Not found' : 'The body has no paragraph yet.',
        )
      : { group: 'Search', label: 'Focus keyword is in the first paragraph', pass: false, detail: needKeyword },
    {
      group: 'Search',
      label: 'Focus keyword is in a subheading',
      pass: Boolean(keyword) && subheadings.some((h) => matchable(h.text).includes(keyword)),
      detail: keyword ? `${subheadings.length} subheading${subheadings.length === 1 ? '' : 's'}` : needKeyword,
    },
    {
      group: 'Search',
      label: 'Links to another page on this site',
      pass: internalLinks > 0,
      detail: internalLinks
        ? `${internalLinks} link${internalLinks === 1 ? '' : 's'}`
        : 'Link to a related article, a project, /services or the Project Passport.',
    },
    {
      group: 'Search',
      label: 'Every image is described',
      pass: undescribed === 0,
      detail: undescribed ? `${undescribed} missing a description` : 'All described',
    },
    {
      group: 'Answer engines',
      label: 'Short answer is 40–60 words',
      pass: inRange(answerWords, TARGETS.answerWords),
      detail: answerWords ? `${answerWords} words` : 'The direct answer to the question in the headline.',
    },
    {
      group: 'Answer engines',
      label: '3 to 5 key takeaways',
      pass: inRange(takeaways, TARGETS.takeaways),
      detail: `${takeaways} so far`,
    },
    {
      group: 'Answer engines',
      label: 'At least 2 questions answered',
      pass: questions >= 2,
      detail: `${questions} so far`,
    },
    {
      group: 'Answer engines',
      label: 'Cites at least one source',
      pass: sources >= 1,
      detail: sources ? `${sources} cited` : 'Where the facts in the article come from.',
    },
    {
      group: 'Readers',
      label: `At least ${TARGETS.words} words`,
      pass: rendered.words >= TARGETS.words,
      detail: `${rendered.words} words, ${rendered.readingMinutes} min read`,
    },
    {
      group: 'Readers',
      label: 'No second headline in the body',
      pass: !bodyHasH1,
      detail: bodyHasH1 ? "Use ## for sections. The headline is already the page's one # heading." : 'None',
    },
    {
      group: 'Readers',
      label: 'Heading levels run in order',
      pass: !skips,
      detail: skips ? 'A heading skips a level, such as ## then ####.' : 'In order',
    },
    {
      group: 'Readers',
      label: 'Names its author',
      pass: Boolean(post.authorName.trim()),
      detail: post.authorName.trim() || 'A named author makes advice easier to trust.',
    },
  ];
}

export function passedCount(checks: Check[]): number {
  return checks.filter((check) => check.pass).length;
}

/* ------------------------------------------------------------------ */
/* Machine-readable copies                                             */
/* ------------------------------------------------------------------ */

function isoDay(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '';
}

/** The article as plain Markdown, at its address plus .md (the llms.txt convention). */
export function markdownCopy(post: PostRecord): string {
  const lines: string[] = [`# ${post.title}`, ''];
  if (post.excerpt) lines.push(`> ${post.excerpt}`, '');
  const author = bylineName(post);
  if (author) lines.push(`Author: ${[author, post.authorRole].filter(Boolean).join(', ')}`);
  if (post.publishedAt) lines.push(`Published: ${isoDay(post.publishedAt)}`);
  if (post.contentUpdatedAt) lines.push(`Updated: ${isoDay(post.contentUpdatedAt)}`);
  lines.push(`Source: ${canonicalOf(post)}`, '');
  if (post.answer) lines.push('## Short answer', post.answer, '');
  if (post.takeaways.length) lines.push('## Key takeaways', ...post.takeaways.map((item) => `- ${item}`), '');
  if (post.bodyMd.trim()) lines.push(post.bodyMd.trim(), '');
  if (post.steps.length) {
    lines.push('## Step by step', ...post.steps.map((step, i) => `${i + 1}. **${step.name}**: ${step.text}`), '');
  }
  if (post.faq.length) {
    lines.push('## Questions');
    for (const row of post.faq) lines.push(`### ${row.q}`, row.a, '');
  }
  if (post.sources.length) {
    lines.push(
      '## Sources',
      ...post.sources.map((s, i) => `${i + 1}. [${s.title}](${s.url})${s.publisher ? `, ${s.publisher}` : ''}`),
      '',
    );
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

function xml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cdata(text: string): string {
  return `<![CDATA[${text.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
}

/** Site-relative href and src made absolute, so a feed reader can follow them. */
function absoluteHtml(html: string): string {
  return html.replace(/(href|src)="\/(?!\/)/g, `$1="${SITE_ORIGIN}/`);
}

export interface FeedItem {
  post: PostRecord;
  html: string;
}

/** RSS 2.0 with full text: feed readers and AI crawlers quote what they are given. */
export function rssFeed(items: FeedItem[]): string {
  const url = `${SITE_ORIGIN}${NEWS_PATH}`;
  const newest = items[0]?.post.publishedAt;
  const entries = items.map(({ post, html }) => {
    const link = canonicalOf(post);
    const lead = post.answer ? `<p><strong>In short:</strong> ${xml(post.answer)}</p>` : '';
    const categories = [sectionLabel(post), ...post.tags].filter(Boolean);
    return [
      '    <item>',
      `      <title>${xml(post.title)}</title>`,
      `      <link>${xml(link)}</link>`,
      `      <guid isPermaLink="true">${xml(link)}</guid>`,
      post.publishedAt ? `      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>` : '',
      `      <description>${xml(searchDescription(post) || plainText(post.bodyMd, 300))}</description>`,
      bylineName(post) ? `      <dc:creator>${xml(bylineName(post))}</dc:creator>` : '',
      ...categories.map((name) => `      <category>${xml(name)}</category>`),
      `      <content:encoded>${cdata(absoluteHtml(lead + html))}</content:encoded>`,
      '    </item>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${xml(`${NEWS_NAME} · ${SITE_NAME}`)}</title>`,
    `    <link>${url}</link>`,
    `    <description>${xml(NEWS_DESCRIPTION)}</description>`,
    `    <language>${LANGUAGE.toLowerCase()}</language>`,
    `    <copyright>${xml(`© ${new Date().getFullYear()} ${SITE_NAME}`)}</copyright>`,
    newest ? `    <lastBuildDate>${new Date(newest).toUTCString()}</lastBuildDate>` : '',
    `    <atom:link href="${url}/rss.xml" rel="self" type="application/rss+xml"/>`,
    ...entries,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter(Boolean)
    .join('\n');
}
