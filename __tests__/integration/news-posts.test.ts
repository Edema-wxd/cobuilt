import { describeWithDatabase, resetDatabase, truncateAll } from '../setup/database';
import { pool, query, queryOne } from '@/lib/db';
import * as posts from '@/lib/repositories/news-posts';
import * as news from '@/lib/repositories/news';
import { EMPTY_POST } from '@/lib/news/post';
import type { PostFields } from '@/lib/news/post';

describeWithDatabase('news articles: publishing rules', () => {
  let actorId: string;

  beforeAll(async () => {
    await resetDatabase();
  }, 60_000);

  beforeEach(async () => {
    await truncateAll();
    const user = await queryOne<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ('editor@test.local', 'x', 'Test Editor', 'editor') RETURNING id`,
    );
    actorId = user!.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  const fields = (overrides: Partial<PostFields> = {}): PostFields => ({
    ...EMPTY_POST,
    title: 'Ocean Ridge update',
    slug: 'ocean-ridge-update',
    bodyMd: '## Progress\n\nThe frame is up.',
    category: 'project_update',
    tags: ['lekki'],
    faq: [{ q: 'When?', a: 'Soon.' }],
    ...overrides,
  });
  const save = (intent: 'save' | 'publish' | 'unpublish', publishAt: string | null = null, markUpdated = false) => ({
    intent,
    publishAt,
    markUpdated,
    actorId,
  });

  it('creates a draft that is not public, with the account as its byline fallback', async () => {
    const { post } = await posts.createPost(fields(), save('save'));
    expect(post.publishedAt).toBeNull();
    expect(post.accountName).toBe('Test Editor');
    expect(post.faq).toEqual([{ q: 'When?', a: 'Soon.' }]);
    expect(await posts.findPublic('ocean-ridge-update')).toBeNull();
    expect(await posts.resolvePublicSlug('ocean-ridge-update')).toEqual({ kind: 'missing' });
  });

  it('publishes now, and a re-publish keeps the original date', async () => {
    const { post } = await posts.createPost(fields(), save('publish'));
    expect(post.publishedAt).not.toBeNull();
    expect(post.everPublished).toBe(true);
    expect(await posts.resolvePublicSlug('ocean-ridge-update')).toEqual({ kind: 'live' });
    // The older lists read the same predicate.
    expect((await news.list({ page: 1, pageSize: 10 })).pagination.total).toBe(1);

    const unpublished = await posts.savePost(post.id, fields(), save('unpublish'));
    expect(unpublished!.post.publishedAt).toBeNull();
    expect(unpublished!.post.heldPublishedAt).toBe(post.publishedAt);
    expect(await posts.findPublic('ocean-ridge-update')).toBeNull();

    const again = await posts.savePost(post.id, fields(), save('publish'));
    expect(again!.post.publishedAt).toBe(post.publishedAt);
  });

  it('schedules a future date, which is not public until it passes', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const { post } = await posts.createPost(fields(), save('publish', future));
    expect(post.publishedAt).toBe(future);
    expect(await posts.findPublic(post.slug)).toBeNull();
  });

  it('sets the updated date only when asked, on a live article', async () => {
    const { post } = await posts.createPost(fields(), save('publish'));
    const typo = await posts.savePost(post.id, fields({ title: 'Ocean Ridge updates' }), save('save'));
    expect(typo!.post.contentUpdatedAt).toBeNull();
    const real = await posts.savePost(post.id, fields(), save('save', null, true));
    expect(real!.post.contentUpdatedAt).not.toBeNull();
  });

  it('keeps a published article’s old address as a redirect, and renaming back removes it', async () => {
    const { post } = await posts.createPost(fields(), save('publish'));
    const renamed = await posts.savePost(post.id, fields({ slug: 'ocean-ridge-topped-out' }), save('save'));
    expect(renamed!.previousSlug).toBe('ocean-ridge-update');
    expect(await posts.resolvePublicSlug('ocean-ridge-update')).toEqual({ kind: 'moved', slug: 'ocean-ridge-topped-out' });

    await posts.savePost(post.id, fields(), save('save'));
    expect(await posts.resolvePublicSlug('ocean-ridge-update')).toEqual({ kind: 'live' });
    const { rows } = await query(`SELECT slug FROM news_article_slugs WHERE slug = 'ocean-ridge-update'`);
    expect(rows).toHaveLength(0);
  });

  it('does not keep a never-published draft’s old address', async () => {
    const { post } = await posts.createPost(fields(), save('save'));
    await posts.savePost(post.id, fields({ slug: 'another' }), save('save'));
    const { rows } = await query(`SELECT slug FROM news_article_slugs`);
    expect(rows).toHaveLength(0);
  });

  it('refuses an address another article lives at, or used to', async () => {
    const first = await posts.createPost(fields(), save('publish'));
    await expect(posts.createPost(fields({ title: 'Other' }), save('save'))).rejects.toThrow(
      'Another article already lives at /news/ocean-ridge-update',
    );
    await posts.savePost(first.post.id, fields({ slug: 'renamed' }), save('save'));
    await expect(posts.createPost(fields({ title: 'Other' }), save('save'))).rejects.toThrow(
      '/news/ocean-ridge-update redirects to “Ocean Ridge update”',
    );
    expect(await posts.slugIsFree('ocean-ridge-update')).toBe(false);
    expect(await posts.slugIsFree('free-address')).toBe(true);
  });

  it('deletes drafts only', async () => {
    const live = await posts.createPost(fields(), save('publish'));
    expect(await posts.deleteDraft(live.post.id)).toBe('not-draft');
    const draft = await posts.createPost(fields({ slug: 'a-draft' }), save('save'));
    expect(await posts.deleteDraft(draft.post.id)).toBe('deleted');
    expect(await posts.getPost(draft.post.id)).toBeNull();
  });

  it('lists related live articles by shared tags', async () => {
    const source = await posts.createPost(fields(), save('publish'));
    await posts.createPost(fields({ slug: 'shares-a-tag', title: 'Shares', category: '' }), save('publish'));
    await posts.createPost(fields({ slug: 'a-draft', title: 'Draft' }), save('save'));
    const related = await posts.relatedPublic(source.post);
    expect(related.map((r) => r.slug)).toEqual(['shares-a-tag']);
  });
});
