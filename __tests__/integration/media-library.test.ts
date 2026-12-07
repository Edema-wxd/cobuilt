import { describeWithDatabase, resetDatabase, truncateAll } from '../setup/database';
import { pool, query, queryOne } from '@/lib/db';
import { listLibrary, recordUpload } from '@/lib/repositories/media-library';

describeWithDatabase('media library', () => {
  let userId: string;

  beforeAll(async () => {
    await resetDatabase();
  }, 60_000);

  beforeEach(async () => {
    await truncateAll();
    const user = await queryOne<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ('editor@test.local', 'x', 'Test Editor', 'editor') RETURNING id`,
    );
    userId = user!.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  const SHARED = 'https://utfs.io/f/site-from-above.webp';

  async function seed(): Promise<void> {
    await recordUpload({ fileKey: 'k1', url: 'https://utfs.io/f/upload-only.png', name: 'brochure-cover.png', sizeBytes: 10, uploadedBy: userId });
    const project = await queryOne<{ id: string }>(
      `INSERT INTO projects (title, slug, status, featured_image_url, open_graph_image_url)
       VALUES ('Ocean Ridge', 'ocean-ridge', 'ongoing', $1, '/images/og-local.jpg') RETURNING id`,
      [SHARED],
    );
    await query(
      `INSERT INTO projects (title, slug, status, featured_image_url, deleted_at)
       VALUES ('Old project', 'old-project', 'completed', 'https://utfs.io/f/deleted-only.jpg', NOW())`,
    );
    const album = await queryOne<{ id: string }>(
      `INSERT INTO gallery_albums (title, slug, category) VALUES ('Site visits', 'site-visits', 'events') RETURNING id`,
    );
    await query(`INSERT INTO gallery_images (album_id, image_url, alt_text) VALUES ($1, $2, 'The site from above, 50% built')`, [
      album!.id,
      SHARED,
    ]);
    await query(
      `INSERT INTO passport_milestones (project_id, milestone_type, title, photo_urls)
       VALUES ($1, 'foundation', 'Foundation poured', ARRAY['https://utfs.io/f/foundation.jpg', '  '])`,
      [project!.id],
    );
    await query(
      `INSERT INTO leadership (full_name, slug, role_title, photo_url, photo_alt)
       VALUES ('Ada Obi', 'ada-obi', 'Director', 'https://utfs.io/f/ada.jpg', 'Portrait of Ada Obi')`,
    );
  }

  it('lists each address once with every use, leaving out deleted records and blanks', async () => {
    await seed();
    const { results, total } = await listLibrary();
    const urls = results.map((image) => image.url).sort();
    expect(urls).toEqual(
      [
        '/images/og-local.jpg',
        'https://utfs.io/f/ada.jpg',
        'https://utfs.io/f/foundation.jpg',
        SHARED,
        'https://utfs.io/f/upload-only.png',
      ].sort(),
    );
    expect(total).toBe(5);

    const shared = results.find((image) => image.url === SHARED)!;
    expect(shared.uses).toEqual(
      expect.arrayContaining([
        { kind: 'project', label: 'Ocean Ridge' },
        { kind: 'gallery', label: 'Site visits' },
      ]),
    );
    expect(shared.alt).toBe('The site from above, 50% built');
    expect(results.find((image) => image.url.endsWith('foundation.jpg'))!.uses).toEqual([
      { kind: 'passport', label: 'Ocean Ridge: Foundation poured' },
    ]);
  });

  it('searches names, descriptions and uses, with wildcards taken literally', async () => {
    await seed();
    expect((await listLibrary({ q: 'brochure' })).results.map((i) => i.url)).toEqual(['https://utfs.io/f/upload-only.png']);
    expect((await listLibrary({ q: 'ada obi' })).results.map((i) => i.url)).toEqual(['https://utfs.io/f/ada.jpg']);
    expect((await listLibrary({ q: '50%' })).results.map((i) => i.url)).toEqual([SHARED]);
    expect((await listLibrary({ q: '%' })).total).toBe(1);
  });

  it('filters by kind and to https addresses, and pages', async () => {
    await seed();
    expect((await listLibrary({ kind: 'gallery' })).results.map((i) => i.url)).toEqual([SHARED]);
    const https = await listLibrary({ httpsOnly: true });
    expect(https.results.every((i) => i.url.startsWith('https://'))).toBe(true);
    expect(https.total).toBe(4);

    const first = await listLibrary({ pageSize: 2, page: 1 });
    const second = await listLibrary({ pageSize: 2, page: 2 });
    const third = await listLibrary({ pageSize: 2, page: 3 });
    expect(first.total).toBe(5);
    const all = [...first.results, ...second.results, ...third.results].map((i) => i.url);
    expect(new Set(all).size).toBe(5);
  });

  it('keeps one row for a repeated upload key', async () => {
    await recordUpload({ fileKey: 'same', url: 'https://utfs.io/f/a.png', name: 'a.png', sizeBytes: 1, uploadedBy: userId });
    await recordUpload({ fileKey: 'same', url: 'https://utfs.io/f/a.png', name: 'a.png', sizeBytes: 1, uploadedBy: userId });
    expect((await listLibrary()).total).toBe(1);
  });
});
