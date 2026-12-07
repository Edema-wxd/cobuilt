import {
  EMPTY_POST,
  firstPostIssue,
  isPublic,
  postFieldsSchema,
  postSchema,
  postState,
  slugify,
} from '@/lib/news/post';

const minimal = { ...EMPTY_POST, title: 'Lekki update', slug: 'lekki-update' };

describe('slugify', () => {
  it('makes a lower-case hyphenated address', () => {
    expect(slugify('Building in  Lagos: Q3')).toBe('building-in-lagos-q3');
  });
  it('folds accents, says & as "and" and drops apostrophes', () => {
    expect(slugify('Café & Developer’s Notes')).toBe('cafe-and-developers-notes');
  });
  it('cuts at a word, never mid-word', () => {
    expect(slugify('alpha beta gamma', 12)).toBe('alpha-beta');
  });
});

describe('postFieldsSchema', () => {
  it('accepts a minimal article and lower-cases a typed address', () => {
    const parsed = postFieldsSchema.parse({ ...minimal, slug: 'Lekki-Update' });
    expect(parsed.slug).toBe('lekki-update');
  });

  it('takes only https addresses for links', () => {
    expect(postFieldsSchema.safeParse({ ...minimal, canonicalUrl: 'http://x.com' }).success).toBe(false);
    expect(postFieldsSchema.safeParse({ ...minimal, canonicalUrl: 'https://x.com/a' }).success).toBe(true);
  });

  it('takes https or site images, never javascript:', () => {
    expect(postFieldsSchema.safeParse({ ...minimal, coverUrl: '/images/a.webp' }).success).toBe(true);
    expect(postFieldsSchema.safeParse({ ...minimal, coverUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(postFieldsSchema.safeParse({ ...minimal, coverUrl: '//evil.com/a.png' }).success).toBe(false);
  });

  it('drops blank FAQ rows and repeated tags, and lower-cases tags', () => {
    const parsed = postFieldsSchema.parse({
      ...minimal,
      faq: [{ q: '', a: ' ' }, { q: 'Q?', a: 'A.' }],
      tags: ['Lekki', 'lekki', ' ', 'Abuja'],
    });
    expect(parsed.faq).toEqual([{ q: 'Q?', a: 'A.' }]);
    expect(parsed.tags).toEqual(['lekki', 'abuja']);
  });

  it('names the field and row of the first problem', () => {
    const result = postFieldsSchema.safeParse({ ...minimal, faq: [{ q: 'A', a: 'B' }, { q: 'Only a question', a: '' }] });
    expect(result.success).toBe(false);
    if (!result.success) expect(firstPostIssue(result.error)).toBe('Questions 2: Each question needs an answer.');
  });

  it('reports limits in the editor’s words', () => {
    const result = postFieldsSchema.safeParse({ ...minimal, seoTitle: 'x'.repeat(71) });
    if (!result.success) expect(firstPostIssue(result.error)).toBe('Search title: Keep it under 70 characters.');
    expect(result.success).toBe(false);
  });

  it('caps the takeaways', () => {
    expect(postFieldsSchema.safeParse({ ...minimal, takeaways: ['1', '2', '3', '4', '5', '6', '7', '8'] }).success).toBe(
      false,
    );
  });
});

describe('postSchema', () => {
  it('needs a description for a cover image', () => {
    const result = postSchema.safeParse({ ...minimal, coverUrl: 'https://cdn.x/a.jpg' });
    expect(result.success).toBe(false);
    if (!result.success) expect(firstPostIssue(result.error)).toMatch(/^Cover description:/);
  });
});

describe('postState', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  it('a draft is never public', () => {
    expect(postState(null, now)).toBe('draft');
    expect(isPublic(null, now)).toBe(false);
  });
  it('a future date is scheduled', () => {
    expect(postState('2026-07-01T00:00:00Z', now)).toBe('scheduled');
    expect(isPublic('2026-07-01T00:00:00Z', now)).toBe(false);
  });
  it('a past date is public', () => {
    expect(postState('2026-05-01T00:00:00Z', now)).toBe('published');
    expect(isPublic('2026-05-01T00:00:00Z', now)).toBe(true);
  });
});
