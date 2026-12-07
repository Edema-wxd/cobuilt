import {
  FrontmatterError,
  MARKDOWN_TEMPLATE,
  MAX_FILE_BYTES,
  importSlug,
  readMarkdownFile,
  writeMarkdownFile,
} from '@/lib/news/frontmatter';
import { EMPTY_POST, postSchema } from '@/lib/news/post';
import type { PostFields } from '@/lib/news/post';

describe('readMarkdownFile', () => {
  it('reads this site’s own keys', () => {
    const result = readMarkdownFile(
      '---\ntitle: Lekki update\nslug: lekki-update\nsummary: Progress.\nfocus_keyword: lekki\ntags: [Lekki, homes]\n---\n\nBody.',
    );
    expect(result.fields).toEqual({
      title: 'Lekki update',
      slug: 'lekki-update',
      excerpt: 'Progress.',
      focusKeyword: 'lekki',
      tags: ['Lekki', 'homes'],
      bodyMd: 'Body.',
    });
  });

  it('maps other site generators’ keys', () => {
    const result = readMarkdownFile(
      [
        '---',
        'meta_title: Search title',
        'permalink: /blog/old-post/',
        'categories: [Press release, Other]',
        'hero_image: { src: "https://cdn.x/a.jpg", alt: "A site" }',
        'author: { name: Ada, job_title: Editor }',
        'references: [https://www.example.com/report]',
        'questions: [{ question: Why?, answer: Because. }]',
        'tldr: Short.',
        '---',
        'Text',
      ].join('\n'),
    );
    expect(result.fields).toMatchObject({
      seoTitle: 'Search title',
      slug: 'old-post',
      category: 'Press release',
      coverUrl: 'https://cdn.x/a.jpg',
      coverAlt: 'A site',
      authorName: 'Ada',
      authorRole: 'Editor',
      sources: [{ title: 'example.com', url: 'https://www.example.com/report', publisher: '' }],
      faq: [{ q: 'Why?', a: 'Because.' }],
      answer: 'Short.',
    });
  });

  it('reports the fields filled in the editor’s labels and order', () => {
    const result = readMarkdownFile('---\ndescription: D\ntitle: T\n---\nB');
    expect(result.filled).toEqual(['Headline', 'Summary', 'Body', 'Search description']);
  });

  it('imports a file with no frontmatter as the body, its # heading as the title', () => {
    const result = readMarkdownFile('# Lekki update\n\nFirst paragraph.');
    expect(result.fields).toEqual({ title: 'Lekki update', bodyMd: 'First paragraph.' });
  });

  it('keeps a # heading in the body when the frontmatter names a different title', () => {
    expect(readMarkdownFile('---\ntitle: Other\n---\n# Lekki\n\nText').fields.bodyMd).toBe('# Lekki\n\nText');
  });

  it('reports bad YAML with its line', () => {
    expect(() => readMarkdownFile('---\ntitle: ok\nslug: [unclosed\n---\nx')).toThrow(/line \d/);
  });

  it('never treats ---js as frontmatter', () => {
    const result = readMarkdownFile('---js\n{ title: require("fs") }\n---\nBody');
    expect(result.fields.title).toBeUndefined();
    expect(result.fields.bodyMd).toContain('require');
  });

  it('does not end the block at a --- inside a value', () => {
    expect(readMarkdownFile('---\ntitle: "a --- b"\n---\nBody').fields.title).toBe('a --- b');
  });

  it('refuses files over the size cap', () => {
    expect(() => readMarkdownFile('x'.repeat(MAX_FILE_BYTES + 1))).toThrow(FrontmatterError);
  });

  it('refuses frontmatter that is not a mapping', () => {
    expect(() => readMarkdownFile('---\n- a\n- b\n---\nx')).toThrow('must be a list of `key: value` lines');
  });

  it('warns about an unreadable date rather than guessing', () => {
    const result = readMarkdownFile('---\ntitle: T\ndate: next tuesday\nweird: 1\n---\nx');
    expect(result.publishedAt).toBeNull();
    expect(result.warnings).toEqual([expect.stringMatching(/not a date/), 'Not used: weird']);
  });

  it('strips a byte-order mark', () => {
    expect(readMarkdownFile('﻿---\ntitle: T\n---\nx').fields.title).toBe('T');
  });
});

describe('writeMarkdownFile', () => {
  const full: PostFields = {
    ...EMPTY_POST,
    title: 'How to check a developer',
    slug: 'check-a-developer',
    excerpt: 'Five checks.',
    bodyMd: '## Visit\n\nGo and see.',
    seoTitle: 'Check a developer',
    metaDescription: 'Five checks before you buy.',
    focusKeyword: 'developer',
    keywords: ['due diligence'],
    category: 'industry_insight',
    tags: ['buying'],
    authorName: 'Ada',
    authorRole: 'Editor',
    coverUrl: 'https://cdn.x/a.jpg',
    coverAlt: 'A site',
    noindex: true,
    answer: 'Visit, read, tie payments.',
    takeaways: ['Visit'],
    faq: [{ q: 'Why?', a: 'Because.' }],
    steps: [{ name: 'Visit', text: 'Go.' }],
    sources: [
      { title: 'Report', url: 'https://example.com/r', publisher: '' },
      { title: 'Law', url: 'https://example.com/l', publisher: 'Gov' },
    ],
    about: ['Lagos'],
  };

  it('round-trips', () => {
    const file = writeMarkdownFile(full, { publishedAt: '2026-05-01T09:00:00.000Z' });
    const read = readMarkdownFile(file);
    expect({ ...EMPTY_POST, ...read.fields }).toEqual(full);
    expect(read.publishedAt).toBe('2026-05-01T09:00:00.000Z');
  });

  it('leaves empty fields out', () => {
    const file = writeMarkdownFile({ ...EMPTY_POST, title: 'T', slug: 't', bodyMd: 'B' });
    expect(file).toBe('---\ntitle: T\nslug: t\n---\n\nB\n');
  });
});

describe('the template', () => {
  it('parses and validates as an article', () => {
    const read = readMarkdownFile(MARKDOWN_TEMPLATE);
    expect(read.warnings).toEqual([]);
    const result = postSchema.safeParse({ ...EMPTY_POST, ...read.fields });
    expect(result.success).toBe(true);
  });
});

describe('importSlug', () => {
  it('falls back from the file’s slug to the title to the file name', () => {
    expect(importSlug({ slug: 'given' }, 'x.md')).toBe('given');
    expect(importSlug({ title: 'A Title' }, 'x.md')).toBe('a-title');
    expect(importSlug({}, 'my_file.md')).toBe('my-file');
    expect(importSlug({}, '.md')).toBe('article');
  });
});
