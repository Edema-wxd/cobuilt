import { query, queryOne, transaction } from '../db';

/**
 * The media library (docs/media-library.md): every image already on the site,
 * so an editor can reuse one rather than upload it again.
 *
 * There is no table of its own. Images are read from where they are used:
 * standalone uploads (the `news_images` table, which holds every upload made
 * through the library, whatever field it was for), gallery photographs,
 * article and project covers and sharing images, leadership portraits,
 * passport photographs, and video and tour thumbnails. One address used in
 * several places is one entry, listing each use. Deleted articles and
 * projects do not count as uses.
 *
 * Deleting is safe by design: only a library upload can be deleted, only when
 * no text anywhere in the database refers to it (findReferences, which reads
 * every column, article bodies and settings included, not just the uses
 * above), and only softly at first. A deleted upload leaves the library at
 * once, can be restored for a day, and is removed for good by the nightly run
 * after one more check; a reference found by then restores it instead.
 */

export const LIBRARY_KINDS = ['upload', 'gallery', 'news', 'project', 'leadership', 'passport', 'video', 'tour'] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const LIBRARY_PAGE_SIZE = 24;

export interface LibraryUse {
  kind: LibraryKind;
  label: string;
}

export interface LibraryImage {
  url: string;
  /** The most recent description written for this image anywhere, if any. */
  alt: string | null;
  uses: LibraryUse[];
  /** When it was last added or used, ISO. */
  lastUsedAt: string;
  /** Set when the image was uploaded to the library: only those can be deleted. */
  uploadId: string | null;
}

export interface LibraryQuery {
  q?: string;
  kind?: LibraryKind | '';
  /** Only https:// addresses: for fields that do not take site paths. */
  httpsOnly?: boolean;
  page?: number;
  pageSize?: number;
}

/** Every use of every image: one row per place an address appears. */
const USES = `
  SELECT i.url, NULL::text AS alt, i.name AS label, 'upload' AS kind, i.created_at AS at
    FROM news_images i WHERE i.deleted_at IS NULL
  UNION ALL
  SELECT g.image_url, g.alt_text, a.title, 'gallery', g.created_at
    FROM gallery_images g JOIN gallery_albums a ON a.id = g.album_id
  UNION ALL
  SELECT n.featured_image_url, n.cover_alt, n.title, 'news', n.updated_at
    FROM news_articles n WHERE n.deleted_at IS NULL
  UNION ALL
  SELECT n.og_image_url, NULL, n.title, 'news', n.updated_at
    FROM news_articles n WHERE n.deleted_at IS NULL
  UNION ALL
  SELECT p.featured_image_url, NULL, p.title, 'project', p.updated_at
    FROM projects p WHERE p.deleted_at IS NULL
  UNION ALL
  SELECT p.open_graph_image_url, NULL, p.title, 'project', p.updated_at
    FROM projects p WHERE p.deleted_at IS NULL
  UNION ALL
  SELECT l.photo_url, l.photo_alt, l.full_name, 'leadership', l.updated_at
    FROM leadership l
  UNION ALL
  SELECT photo.url, NULL, p.title || COALESCE(': ' || NULLIF(btrim(m.title), ''), ''), 'passport', m.updated_at
    FROM passport_milestones m
    JOIN projects p ON p.id = m.project_id AND p.deleted_at IS NULL
    CROSS JOIN LATERAL unnest(m.photo_urls) AS photo(url)
  UNION ALL
  SELECT v.thumbnail_url, NULL, v.title, 'video', v.updated_at
    FROM videos v
  UNION ALL
  SELECT t.thumbnail_url, NULL, t.tour_name, 'tour', t.updated_at
    FROM virtual_tours t
`;

/** Escapes LIKE's wildcards so a search for "50%" means those characters. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

interface LibraryRow {
  url: string;
  alt: string | null;
  uses: { kind: LibraryKind; label: string }[];
  last_used_at: Date;
  upload_id: string | null;
  total: string;
}

export async function listLibrary(options: LibraryQuery = {}): Promise<{ results: LibraryImage[]; total: number }> {
  const q = options.q?.trim() ?? '';
  const pageSize = Math.min(Math.max(options.pageSize ?? LIBRARY_PAGE_SIZE, 1), 100);
  const page = Math.max(options.page ?? 1, 1);

  const { rows } = await query<LibraryRow>(
    `WITH uses AS (
       SELECT btrim(url) AS url, NULLIF(btrim(alt), '') AS alt, COALESCE(NULLIF(btrim(label), ''), 'Untitled') AS label,
              kind, at
         FROM (${USES}) u
        WHERE url IS NOT NULL AND btrim(url) <> ''
          AND (btrim(url) LIKE 'https://%' OR (NOT $3 AND btrim(url) LIKE '/%' AND btrim(url) NOT LIKE '//%'))
     )
     SELECT url,
            (array_agg(alt ORDER BY at DESC) FILTER (WHERE alt IS NOT NULL))[1] AS alt,
            jsonb_agg(DISTINCT jsonb_build_object('kind', kind, 'label', label)) AS uses,
            max(at) AS last_used_at,
            (SELECT i.id FROM news_images i WHERE btrim(i.url) = uses.url AND i.deleted_at IS NULL
              ORDER BY i.created_at LIMIT 1) AS upload_id,
            count(*) OVER () AS total
       FROM uses
      GROUP BY url
     HAVING ($1 = '' OR bool_or(url ILIKE $2 OR label ILIKE $2 OR COALESCE(alt, '') ILIKE $2))
        AND ($4 = '' OR bool_or(kind = $4))
      ORDER BY max(at) DESC, url
      LIMIT $5 OFFSET $6`,
    [q, likePattern(q), options.httpsOnly ?? false, options.kind ?? '', pageSize, (page - 1) * pageSize],
  );

  return {
    total: rows.length ? Number(rows[0]!.total) : 0,
    results: rows.map((row) => ({
      url: row.url,
      alt: row.alt,
      uses: row.uses,
      lastUsedAt: new Date(row.last_used_at).toISOString(),
      uploadId: row.upload_id,
    })),
  };
}

/** Records an image uploaded through the library. A repeated key keeps one row. */
export async function recordUpload(input: {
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

// ---------------------------------------------------------------------------
// Safe deletion
// ---------------------------------------------------------------------------

/** How long a deleted upload can be restored before the nightly run removes it. */
export const DELETE_GRACE_HOURS = 24;

/**
 * Tables that record history rather than show anything: a reference there
 * cannot become a broken image. Every other table is searched.
 */
const NOT_SHOWN = [
  'news_images',
  'audit_log',
  'cms_sync_log',
  'page_views',
  'chat_events',
  'whatsapp_messages',
  'refresh_tokens',
  'schema_migrations',
  'document_download_days',
  // Applicants' personal data: never named on the media screen.
  'job_applications',
  'job_application_cvs',
];

const TABLE_LABELS: Record<string, string> = {
  vacancies: 'Vacancy',
  news_articles: 'News article',
  news_article_slugs: 'News article address',
  projects: 'Project',
  passport_milestones: 'Passport milestone',
  gallery_images: 'Gallery photo',
  gallery_albums: 'Gallery album',
  leadership: 'Leadership profile',
  services: 'Service',
  videos: 'Video',
  virtual_tours: '3D tour',
  documents: 'Download',
  faqs: 'FAQ',
  site_settings: 'Site settings',
  users: 'Account',
};

/** Columns that name a row, in the order they are preferred. */
const NAME_COLUMNS = ['title', 'tour_name', 'full_name', 'name', 'question', 'key', 'slug', 'email'];

export interface ImageReference {
  /** What kind of record refers to the image: "News article". */
  where: string;
  /** Which one, when the record has a name: its title. */
  label: string | null;
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Every record that refers to any of `needles` (an upload's address and its
 * storage key), searching every text, JSON and text-array column of every
 * table that shows anything. Up to five records a table.
 */
export async function findReferences(needles: readonly string[]): Promise<ImageReference[]> {
  const patterns = [...new Set(needles.map((n) => n.trim()).filter((n) => n.length >= 8))].map(
    (n) => `%${escapeLike(n)}%`,
  );
  if (patterns.length === 0) return [];

  const { rows: columns } = await query<{ table_name: string; column_name: string; searchable: boolean }>(
    `SELECT c.table_name, c.column_name,
            (c.data_type IN ('text', 'character varying', 'json', 'jsonb')
              OR (c.data_type = 'ARRAY' AND c.udt_name IN ('_text', '_varchar'))) AS searchable
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
      WHERE c.table_schema = 'public' AND c.table_name <> ALL($1::text[])
      ORDER BY c.table_name, c.ordinal_position`,
    [NOT_SHOWN],
  );

  const tables = new Map<string, { searchable: string[]; names: string[] }>();
  for (const column of columns) {
    const entry = tables.get(column.table_name) ?? { searchable: [], names: [] };
    if (column.searchable) entry.searchable.push(column.column_name);
    if (NAME_COLUMNS.includes(column.column_name)) entry.names.push(column.column_name);
    tables.set(column.table_name, entry);
  }

  const references: ImageReference[] = [];
  for (const [table, { searchable, names }] of tables) {
    if (searchable.length === 0) continue;
    const matches = searchable
      .flatMap((column) => patterns.map((_, i) => `${quoteIdent(column)}::text LIKE $${i + 1}`))
      .join(' OR ');
    const preferred = NAME_COLUMNS.filter((name) => names.includes(name)).map(quoteIdent);
    const label = preferred.length ? `COALESCE(${preferred.map((c) => `NULLIF(btrim(${c}::text), '')`).join(', ')})` : 'NULL';
    const { rows } = await query<{ label: string | null }>(
      `SELECT ${label} AS label FROM ${quoteIdent(table)} WHERE ${matches} LIMIT 5`,
      patterns,
    );
    const where = TABLE_LABELS[table] ?? table.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
    for (const row of rows) references.push({ where, label: row.label });
  }
  return references;
}

export interface LibraryUpload {
  id: string;
  url: string;
  name: string;
  fileKey: string;
  sizeBytes: number;
  createdAt: string;
  deletedAt: string | null;
}

interface UploadRow {
  id: string;
  url: string;
  name: string;
  file_key: string;
  size_bytes: number;
  created_at: Date;
  deleted_at: Date | null;
}

const uploadOf = (row: UploadRow): LibraryUpload => ({
  id: row.id,
  url: row.url,
  name: row.name,
  fileKey: row.file_key,
  sizeBytes: row.size_bytes,
  createdAt: new Date(row.created_at).toISOString(),
  deletedAt: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
});

const UPLOAD_COLUMNS = 'id, url, name, file_key, size_bytes, created_at, deleted_at';

export async function getUpload(id: string): Promise<LibraryUpload | null> {
  const row = await queryOne<UploadRow>(`SELECT ${UPLOAD_COLUMNS} FROM news_images WHERE id = $1`, [id]);
  return row ? uploadOf(row) : null;
}

/** Where an upload is referred to. Empty means it can be deleted without breaking anything. */
export function referencesTo(upload: Pick<LibraryUpload, 'url' | 'fileKey'>): Promise<ImageReference[]> {
  return findReferences([upload.fileKey, upload.url]);
}

export type DeleteOutcome =
  | { status: 'deleted'; upload: LibraryUpload }
  | { status: 'in-use'; references: ImageReference[] }
  | { status: 'missing' };

/**
 * Deletes an upload softly, if nothing refers to it. The row is locked while
 * it is checked, so two deletions cannot race.
 */
export async function softDeleteUpload(id: string, actorId: string): Promise<DeleteOutcome> {
  return transaction(async (client) => {
    const { rows } = await client.query<UploadRow>(
      `SELECT ${UPLOAD_COLUMNS} FROM news_images WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    const row = rows[0];
    if (!row) return { status: 'missing' } as const;
    const references = await referencesTo(uploadOf(row));
    if (references.length) return { status: 'in-use', references } as const;
    const { rows: updated } = await client.query<UploadRow>(
      `UPDATE news_images SET deleted_at = NOW(), deleted_by = $2 WHERE id = $1 RETURNING ${UPLOAD_COLUMNS}`,
      [id, actorId],
    );
    return { status: 'deleted', upload: uploadOf(updated[0]!) } as const;
  });
}

/** Brings a deleted upload back into the library. False if it is not deleted. */
export async function restoreUpload(id: string): Promise<LibraryUpload | null> {
  const row = await queryOne<UploadRow>(
    `UPDATE news_images SET deleted_at = NULL, deleted_by = NULL
      WHERE id = $1 AND deleted_at IS NOT NULL RETURNING ${UPLOAD_COLUMNS}`,
    [id],
  );
  return row ? uploadOf(row) : null;
}

/** Deleted uploads not yet removed for good, most recent first. */
export async function listDeletedUploads(): Promise<LibraryUpload[]> {
  const { rows } = await query<UploadRow>(
    `SELECT ${UPLOAD_COLUMNS} FROM news_images WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 200`,
  );
  return rows.map(uploadOf);
}

/**
 * The nightly removal: each upload deleted more than a day ago is checked for
 * references once more. One that is referred to again is restored; any other
 * has its stored file deleted and then its row. A file storage will not delete
 * keeps its row, to be tried again the next night.
 */
export async function purgeDeletedUploads(
  deleteStored: (fileKey: string) => Promise<void>,
  graceHours = DELETE_GRACE_HOURS,
): Promise<{ removed: LibraryUpload[]; restored: LibraryUpload[]; failed: LibraryUpload[] }> {
  const { rows } = await query<UploadRow>(
    `SELECT ${UPLOAD_COLUMNS} FROM news_images
      WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - make_interval(hours => $1)
      ORDER BY deleted_at LIMIT 200`,
    [graceHours],
  );
  const result = { removed: [] as LibraryUpload[], restored: [] as LibraryUpload[], failed: [] as LibraryUpload[] };
  for (const upload of rows.map(uploadOf)) {
    if ((await referencesTo(upload)).length) {
      await restoreUpload(upload.id);
      result.restored.push(upload);
      continue;
    }
    try {
      await deleteStored(upload.fileKey);
    } catch {
      result.failed.push(upload);
      continue;
    }
    await query(`DELETE FROM news_images WHERE id = $1 AND deleted_at IS NOT NULL`, [upload.id]);
    result.removed.push(upload);
  }
  return result;
}
