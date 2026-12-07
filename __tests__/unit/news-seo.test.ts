import { renderMarkdown } from '@/lib/news/markdown';
import { EMPTY_POST } from '@/lib/news/post';
import {
  CHECK_COUNT,
  auditPost,
  cardUrl,
  indexJsonLd,
  jsonLdScript,
  markdownCopy,
  passedCount,
  postJsonLd,
  postMetadata,
  rssFeed,
} from '@/lib/news/seo';
import type { PostRecord } from '@/lib/news/seo';
import { SITE_NAME, SITE_ORIGIN } from '@/lib/news/site';

const post: PostRecord = {
  ...EMPTY_POST,
  id: '1',
  title: 'Lekki update',
  slug: 'lekki-update',
  excerpt: 'Progress on site.',
  bodyMd: 'Body text.',
  publishedAt: '2026-05-01T09:00:00.000Z',
  contentUpdatedAt: null,
  updatedAt: '2026-05-02T09:00:00.000Z',
  accountName: 'Account Holder',
};

type Graph = { '@graph': Record<string, unknown>[] };
const node = (graph: Graph, type: string) => graph['@graph'].find((n) => n['@type'] === type);

describe('postMetadata', () => {
  it('uses the headline plus the site name, or the search title exactly', () => {
    expect(postMetadata(post).title).toEqual({ absolute: `Lekki update · ${SITE_NAME}` });
    expect(postMetadata({ ...post, seoTitle: 'Exactly this' }).title).toEqual({ absolute: 'Exactly this' });
  });

  it('points the canonical at the article, or at the original', () => {
    expect(postMetadata(post).alternates?.canonical).toBe(`${SITE_ORIGIN}/news/lekki-update`);
    expect(postMetadata({ ...post, canonicalUrl: 'https://other.com/a' }).alternates?.canonical).toBe(
      'https://other.com/a',
    );
  });

  it('is indexable with large previews by default; noindex still follows links', () => {
    expect(postMetadata(post).robots).toMatchObject({ index: true, googleBot: { 'max-image-preview': 'large' } });
    expect(postMetadata({ ...post, noindex: true }).robots).toEqual({ index: false, follow: true });
  });

  it('shares the generated card, versioned by the last save, unless a social image is set', () => {
    const images = (m: ReturnType<typeof postMetadata>) => (m.openGraph as { images: { url: string }[] }).images;
    expect(images(postMetadata(post))[0]!.url).toBe(cardUrl(post));
    expect(cardUrl(post)).toMatch(/\/news\/lekki-update\/card\?v=[0-9a-z]+$/);
    expect(images(postMetadata({ ...post, ogImageUrl: 'https://cdn.x/og.jpg' }))[0]!.url).toBe('https://cdn.x/og.jpg');
  });

  it('links the Markdown copy and the feed', () => {
    expect(postMetadata(post).alternates?.types).toEqual({
      'application/rss+xml': `${SITE_ORIGIN}/news/rss.xml`,
      'text/markdown': `${SITE_ORIGIN}/news/lekki-update.md`,
    });
  });
});

describe('postJsonLd', () => {
  const rendered = renderMarkdown(post.bodyMd);

  it('carries dates, author and publisher, falling back to the organisation', () => {
    const article = node(postJsonLd(post, rendered), 'BlogPosting')!;
    expect(article.datePublished).toBe(post.publishedAt);
    expect(article.dateModified).toBe(post.publishedAt);
    expect(article.author).toEqual({ '@id': `${SITE_ORIGIN}/#organization` });
    const named = node(postJsonLd({ ...post, authorName: 'Ada', authorRole: 'Editor' }, rendered), 'BlogPosting')!;
    expect(named.author).toMatchObject({ '@type': 'Person', name: 'Ada', jobTitle: 'Editor' });
  });

  it('uses the substantive-update date as dateModified', () => {
    const article = node(postJsonLd({ ...post, contentUpdatedAt: '2026-06-01T00:00:00.000Z' }, rendered), 'BlogPosting')!;
    expect(article.dateModified).toBe('2026-06-01T00:00:00.000Z');
  });

  it('adds FAQPage and HowTo only when the article has them', () => {
    expect(node(postJsonLd(post, rendered), 'FAQPage')).toBeUndefined();
    expect(node(postJsonLd(post, rendered), 'HowTo')).toBeUndefined();
    const full = postJsonLd({ ...post, faq: [{ q: 'Q', a: 'A' }], steps: [{ name: 'S', text: 'T' }] }, rendered);
    expect(node(full, 'FAQPage')).toBeDefined();
    expect(node(full, 'HowTo')).toMatchObject({ step: [{ position: 1, url: `${SITE_ORIGIN}/news/lekki-update#step-1` }] });
  });

  it('carries the short answer, sources and topics', () => {
    const article = node(
      postJsonLd(
        {
          ...post,
          answer: 'Short.',
          takeaways: ['One'],
          about: ['Lagos'],
          sources: [{ title: 'R', url: 'https://x.com', publisher: 'P' }],
        },
        rendered,
      ),
      'BlogPosting',
    )!;
    expect(article.abstract).toBe('Short.');
    expect(article.speakable).toEqual({ '@type': 'SpeakableSpecification', cssSelector: ['#short-answer', '#key-takeaways'] });
    expect(article.about).toEqual([{ '@type': 'Thing', name: 'Lagos' }]);
    expect(article.citation).toEqual([
      { '@type': 'CreativeWork', name: 'R', url: 'https://x.com', publisher: { '@type': 'Organization', name: 'P' } },
    ]);
  });

  it('leaves missing values out rather than writing them empty', () => {
    const article = node(postJsonLd({ ...post, excerpt: '' }, rendered), 'BlogPosting')!;
    expect('description' in article).toBe(false);
    expect('abstract' in article).toBe(false);
    expect('citation' in article).toBe(false);
  });

  it('escapes < so a title cannot close the script tag', () => {
    const script = jsonLdScript(postJsonLd({ ...post, title: '</script><b>' }, rendered));
    expect(script).not.toContain('</script>');
  });
});

describe('indexJsonLd', () => {
  it('lists the articles in order', () => {
    const graph = indexJsonLd([
      { slug: 'a', title: 'A', excerpt: '', metaDescription: '', publishedAt: null },
      { slug: 'b', title: 'B', excerpt: '', metaDescription: '', publishedAt: null },
    ]);
    expect((node(graph, 'ItemList')!.itemListElement as { name: string }[]).map((i) => i.name)).toEqual(['A', 'B']);
  });
});

describe('auditPost', () => {
  const good = {
    ...EMPTY_POST,
    title: 'How to check a developer track record',
    slug: 'developer-track-record',
    seoTitle: 'How to check a developer track record',
    excerpt: 'Five checks that show whether a developer finishes what it starts, before you buy.',
    metaDescription: 'Five checks that show whether a developer track record holds up, and what to ask for before you buy off-plan.',
    focusKeyword: 'developer track record',
    answer: Array.from({ length: 45 }, () => 'word').join(' '),
    takeaways: ['One', 'Two', 'Three'],
    faq: [
      { q: 'Q1', a: 'A1' },
      { q: 'Q2', a: 'A2' },
    ],
    sources: [{ title: 'S', url: 'https://x.com', publisher: '' }],
    authorName: 'Ada',
    bodyMd: `A developer track record is the first thing to check. See [our projects](/projects).\n\n## Reading a developer track record\n\n${'word '.repeat(620)}`,
  };

  it('passes an article set up to be found and quoted', () => {
    const checks = auditPost(good, renderMarkdown(good.bodyMd));
    expect(checks).toHaveLength(CHECK_COUNT);
    expect(checks.filter((c) => !c.pass)).toEqual([]);
    expect(passedCount(checks)).toBe(CHECK_COUNT);
  });

  it('flags a body h1, a skipped level and an undescribed image', () => {
    const body = '# Second headline\n\n## Part\n\n#### Deep\n\n![](https://cdn.x/a.jpg)';
    const failing = auditPost({ ...good, bodyMd: body }, renderMarkdown(body))
      .filter((c) => !c.pass)
      .map((c) => c.label);
    expect(failing).toEqual(
      expect.arrayContaining(['No second headline in the body', 'Heading levels run in order', 'Every image is described']),
    );
  });

  it('asks for a keyword in every keyword check when none is set', () => {
    const checks = auditPost({ ...good, focusKeyword: '' }, renderMarkdown(good.bodyMd)).filter((c) =>
      c.label.startsWith('Focus keyword is in'),
    );
    expect(checks).toHaveLength(5);
    for (const check of checks) expect(check).toMatchObject({ pass: false, detail: 'Set a focus keyword first.' });
  });

  it('matches the keyword in the address by its slug form', () => {
    const address = auditPost({ ...good, focusKeyword: 'Developer  Track-Record' }, renderMarkdown(good.bodyMd)).find(
      (c) => c.label === 'Focus keyword is in the address',
    );
    expect(address?.pass).toBe(true);
  });
});

describe('machine-readable copies', () => {
  it('writes the Markdown copy with its sections', () => {
    const copy = markdownCopy({ ...post, answer: 'Short.', faq: [{ q: 'Q', a: 'A' }] });
    expect(copy).toContain('# Lekki update\n\n> Progress on site.');
    expect(copy).toContain('Author: Account Holder');
    expect(copy).toContain(`Source: ${SITE_ORIGIN}/news/lekki-update`);
    expect(copy).toContain('## Short answer\nShort.');
    expect(copy).toContain('## Questions\n### Q\nA');
  });

  it('writes a full-text feed, escaping text and splitting CDATA', () => {
    const feed = rssFeed([{ post: { ...post, title: 'A & B', answer: 'Yes' }, html: '<p>x ]]> <a href="/p">y</a></p>' }]);
    expect(feed).toContain('<title>A &amp; B</title>');
    expect(feed).toContain(']]]]><![CDATA[>');
    expect(feed).toContain(`href="${SITE_ORIGIN}/p"`);
    expect(feed).toContain('<strong>In short:</strong> Yes');
  });
});
